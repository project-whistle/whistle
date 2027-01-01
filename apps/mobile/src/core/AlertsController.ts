import type { LocationAdapter, NavigationAdapter } from '../adapters/types';
import { ApiError, type WhistleApi } from '../api/WhistleApi';
import type { Alert } from '../domain/types';
import type { Clock } from './clock';
import { actionError, confirmed, type ActionError } from './confirmed';
import { freshFix } from './fix';
import { opposite, route, type Route } from './geo';
import { Store } from './Store';

export const alertTiming = {
  listMs: 5_000,
  openMs: 3_000,
  maxMs: 30_000,
  /** The backend forgets a direction after 20 seconds. */
  approachMs: 8_000,
  /** A position nobody could confirm for this long is dropped. */
  forgetMs: 60_000,
};

/** One alert with the way there, worked out on this phone. */
export type AlertItem = { alert: Alert; route: Route | null };

export type OpenAlert = AlertItem & {
  connected: boolean;
  sending: boolean;
  error: ActionError | null;
  navigating: boolean;
  /** Back in the app, and asking anew before any position is shown. */
  checking: boolean;
  /** Set once it is over for this person. Every position is gone by then. */
  over: 'ended' | 'no_access' | null;
};

export type AlertsState = { items: AlertItem[]; hidden: string[]; open: OpenAlert | null };

type Question = { epoch: number; number: number };

type Deps = {
  api: WhistleApi;
  clock: Clock;
  location: LocationAdapter;
  navigation: NavigationAdapter;
  newId: () => string;
};

const withoutPosition = (alert: Alert): Alert => ({ ...alert, approx: null, exact: null });
/** The backend does not say what this person may see, so they see nothing. */
const denied = (error: ApiError) => error.status === 401 || error.status === 403;

/**
 * Other people's calls for help. Positions live in this object only and are never saved.
 *
 * What a person may see can change while a reply is on its way. So every reply is checked against
 * an epoch, which moves on whenever positions are taken away. Older replies then count for nothing.
 */
export class AlertsController extends Store<AlertsState> {
  private stopList: (() => void) | null = null;
  private stopOpen: (() => void) | null = null;
  private stopApproach: (() => void) | null = null;
  private stopForget: Partial<Record<'list' | 'open', () => void>> = {};
  private failures = { list: 0, open: 0 };
  private epoch = { list: 0, open: 0 };
  /** When the list was last confirmed. */
  private listSeenAt = 0;
  /** Questions about the open alert are numbered, and this is the one whose answer is shown. */
  private asked = 0;
  private shown = 0;
  private foreground = true;
  private disposed = false;

  constructor(private readonly deps: Deps) {
    super({ items: [], hidden: [], open: null });
  }

  start(): void {
    void this.refresh();
  }

  dispose(): void {
    this.disposed = true;
    this.stopTimers();
    this.deps.navigation.stop();
    this.forgetListeners();
  }

  setForeground(foreground: boolean): void {
    if (foreground === this.foreground) return;
    this.foreground = foreground;
    this.stopTimers();
    if (!foreground) {
      // Nothing shows a position again before the backend has confirmed it.
      this.hidePositions();
      return;
    }
    this.forgetLater('list');
    void this.refresh();
    if (this.running()) {
      this.forgetLater('open');
      void this.syncOpen();
      if (this.getState().open?.navigating) this.reportApproach();
    }
  }

  // The list. A push message would only be a reason to refresh it sooner.

  async refresh(): Promise<void> {
    this.stopList?.();
    const epoch = ++this.epoch.list;
    const current = () => !this.disposed && this.epoch.list === epoch;
    try {
      const alerts = await this.deps.api.getAlerts();
      const items = current() ? await this.locate(alerts) : [];
      if (!current()) return;
      this.failures.list = 0;
      this.listSeenAt = this.deps.clock.elapsed();
      this.forgetLater('list');
      const { hidden } = this.getState();
      this.set({
        ...this.getState(),
        items,
        hidden: hidden.filter((id) => alerts.some((alert) => alert.id === id)),
      });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (!current()) return;
      this.failures.list++;
      if (denied(error)) this.set({ ...this.getState(), items: [] });
    }
    if (!this.foreground) return;
    this.stopList = this.deps.clock.after(this.delay('list', alertTiming.listMs), () => void this.refresh());
  }

  /** Puts the notice away. The alert stays in the community tab. */
  hide(id: string): void {
    this.set({ ...this.getState(), hidden: [...this.getState().hidden, id] });
  }

  open(id: string): void {
    const item = this.getState().items.find(({ alert }) => alert.id === id);
    if (!item) return;
    this.epoch.open++;
    this.failures.open = 0;
    this.hide(id);
    this.set({
      ...this.getState(),
      open: { ...item, connected: true, sending: false, error: null, navigating: false, checking: false, over: null },
    });
    this.forgetLater('open', this.deps.clock.elapsed() - this.listSeenAt);
    void this.syncOpen();
  }

  close(): void {
    this.epoch.open++;
    this.stopOpen?.();
    this.stopForget.open?.();
    this.stopNavigation();
    this.set({ ...this.getState(), open: null });
    void this.refresh();
  }

  async respond(note: string | null): Promise<void> {
    const { open } = this.getState();
    if (!open || open.over || open.sending || open.alert.responded) return;
    const { id } = open.alert;
    const question = this.ask();
    this.patch({ sending: true, error: null });
    let error: ActionError | null = null;
    try {
      const alert = await confirmed(this.deps, (key) => this.deps.api.respond(id, note, key));
      await this.update(alert, question);
    } catch (reason) {
      error = actionError(reason);
    }
    if (!this.isOpen(id)) return;
    this.patch({ sending: false, error });
    if (error || !this.getState().open?.alert.responded) void this.syncOpen();
  }

  // Going there

  startNavigation(): void {
    const { open } = this.getState();
    if (!open?.alert.exact || !open.alert.responded || open.over || open.navigating) return;
    this.deps.navigation.lead(open.alert.exact);
    this.patch({ navigating: true });
    this.reportApproach();
  }

  stopNavigation(): void {
    this.stopApproach?.();
    this.deps.navigation.stop();
    if (this.getState().open?.navigating) this.patch({ navigating: false });
  }

  private reportApproach(): void {
    this.stopApproach?.();
    const { open } = this.getState();
    if (this.disposed || !this.foreground || !open?.navigating) return;
    if (open.route) {
      const from = opposite(open.route.towards);
      this.deps.api
        .reportApproach(open.alert.id, from, open.route.miles, this.deps.newId())
        .catch(() => undefined);
    }
    this.stopApproach = this.deps.clock.after(alertTiming.approachMs, () => this.reportApproach());
  }

  // Following the open alert

  private async syncOpen(): Promise<void> {
    this.stopOpen?.();
    const id = this.getState().open?.alert.id;
    if (!id || !this.foreground || !this.running()) return;
    const question = this.ask();
    try {
      const alert = await this.deps.api.getAlert(id);
      if (!this.stillCounts(question)) return;
      this.failures.open = 0;
      if (alert.status === 'ended') return this.finish('ended', alert);
      this.patch({ connected: true });
      await this.update(alert, question);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (!this.stillCounts(question)) return;
      // The same answer for "never existed" and "not for you any more".
      if (error.status === 404) return this.finish('no_access');
      this.failures.open++;
      this.patch({ connected: false });
      if (denied(error)) this.dropPosition();
    }
    if (!this.running()) return;
    this.stopOpen?.();
    this.stopOpen = this.deps.clock.after(this.delay('open', alertTiming.openMs), () => void this.syncOpen());
  }

  private ask = (): Question => ({ epoch: this.epoch.open, number: ++this.asked });
  private stillCounts = ({ epoch }: Question) => !this.disposed && this.epoch.open === epoch;

  /** Shows an answer, unless something newer is shown already or the position has been taken away. */
  private async update(alert: Alert, question: Question): Promise<void> {
    const outdated = () => {
      const { open } = this.getState();
      if (!this.stillCounts(question) || !open || open.over) return true;
      const newer = alert.revision - open.alert.revision;
      return newer < 0 || (newer === 0 && question.number < this.shown);
    };
    if (outdated()) return;
    const [item] = await this.locate([alert]);
    if (!item || outdated()) return;
    this.shown = question.number;
    this.forgetLater('open');
    this.patch({ ...item, checking: false });
    if (!this.getState().open?.navigating) return;
    if (alert.exact) this.deps.navigation.lead(alert.exact);
    else this.stopNavigation();
  }

  private finish(over: 'ended' | 'no_access', latest?: Alert): void {
    const { open, items } = this.getState();
    if (!open) return;
    this.epoch.open++;
    this.stopOpen?.();
    this.stopForget.open?.();
    this.stopNavigation();
    const { id } = open.alert;
    this.set({
      ...this.getState(),
      items: items.filter(({ alert }) => alert.id !== id),
      open: {
        ...open,
        alert: withoutPosition(latest ?? open.alert),
        route: null,
        sending: false,
        navigating: false,
        checking: false,
        connected: true,
        over,
      },
    });
    // A list that is on its way may still contain it.
    void this.refresh();
  }

  private dropPosition(): void {
    const { open } = this.getState();
    if (!open) return;
    this.epoch.open++;
    this.stopNavigation();
    this.patch({ alert: withoutPosition(open.alert), route: null, checking: false });
  }

  /** Directions go on by themselves once the position is confirmed again. */
  private hidePositions(): void {
    this.epoch.open++;
    this.epoch.list++;
    this.deps.navigation.stop();
    const { open, items } = this.getState();
    this.set({
      ...this.getState(),
      items: items.map(({ alert }) => ({ alert: withoutPosition(alert), route: null })),
      open: open && !open.over ? { ...open, alert: withoutPosition(open.alert), route: null, checking: true } : open,
    });
  }

  private forgetLater(what: 'list' | 'open', age = 0): void {
    this.stopForget[what]?.();
    this.stopForget[what] = this.deps.clock.after(Math.max(0, alertTiming.forgetMs - age), () => {
      if (what === 'list') return this.set({ ...this.getState(), items: [] });
      this.dropPosition();
      // An answer on its way does not count any more, so ask again.
      void this.syncOpen();
    });
  }

  private async locate(alerts: Alert[]): Promise<AlertItem[]> {
    const me = alerts.length > 0 ? await freshFix(this.deps) : null;
    return alerts.map((alert) => {
      const place = alert.exact ?? alert.approx;
      return { alert, route: me && place ? route(me, place) : null };
    });
  }

  private patch(part: Partial<OpenAlert>): void {
    const { open } = this.getState();
    if (open) this.set({ ...this.getState(), open: { ...open, ...part } });
  }

  private isOpen = (id: string) => !this.disposed && this.getState().open?.alert.id === id;
  private running = () => !this.disposed && this.getState().open !== null && !this.getState().open?.over;
  private delay = (what: 'list' | 'open', ms: number) => Math.min(ms * 2 ** this.failures[what], alertTiming.maxMs);

  private stopTimers(): void {
    this.stopList?.();
    this.stopOpen?.();
    this.stopApproach?.();
    this.stopForget.list?.();
    this.stopForget.open?.();
  }
}
