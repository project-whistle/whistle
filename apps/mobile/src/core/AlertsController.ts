import type { LocationAdapter, NavigationAdapter } from '../adapters/types';
import { ApiError, type WhistleApi } from '../api/WhistleApi';
import type { Alert } from '../domain/types';
import type { Clock } from './clock';
import { actionError, confirmed, type ActionError } from './confirmed';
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
  /** Set once it is over for this person. Every position is gone by then. */
  over: 'ended' | 'no_access' | null;
};

export type AlertsState = { items: AlertItem[]; hidden: string[]; open: OpenAlert | null };

type Deps = {
  api: WhistleApi;
  clock: Clock;
  location: LocationAdapter;
  navigation: NavigationAdapter;
  newId: () => string;
};

const withoutPosition = (alert: Alert): Alert => ({ ...alert, approx: null, exact: null });

/** Other people's calls for help. Positions live in this object only and are never saved. */
export class AlertsController extends Store<AlertsState> {
  private stopList: (() => void) | null = null;
  private stopOpen: (() => void) | null = null;
  private stopApproach: (() => void) | null = null;
  private failures = { list: 0, open: 0 };
  private seenAt = { list: 0, open: 0 };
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
    if (!foreground) return;
    void this.refresh();
    if (this.running()) {
      void this.syncOpen();
      if (this.getState().open?.navigating) this.reportApproach();
    }
  }

  // The list. A push message would only be a reason to refresh it sooner.

  async refresh(): Promise<void> {
    this.stopList?.();
    try {
      const alerts = await this.deps.api.getAlerts();
      const items = await this.locate(alerts);
      if (this.disposed) return;
      this.failures.list = 0;
      this.seenAt.list = this.deps.clock.now();
      const { hidden } = this.getState();
      this.set({
        ...this.getState(),
        items,
        hidden: hidden.filter((id) => alerts.some((alert) => alert.id === id)),
      });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (this.disposed) return;
      this.failures.list++;
      if (this.getState().items.length > 0 && this.expired('list')) this.set({ ...this.getState(), items: [] });
    }
    if (!this.foreground) return;
    this.stopList?.();
    this.stopList = this.deps.clock.after(this.delay('list', alertTiming.listMs), () => void this.refresh());
  }

  /** Puts the notice away. The alert stays in the community tab. */
  hide(id: string): void {
    this.set({ ...this.getState(), hidden: [...this.getState().hidden, id] });
  }

  open(id: string): void {
    const item = this.getState().items.find(({ alert }) => alert.id === id);
    if (!item) return;
    this.seenAt.open = this.deps.clock.now();
    this.failures.open = 0;
    this.hide(id);
    this.set({
      ...this.getState(),
      open: { ...item, connected: true, sending: false, error: null, navigating: false, over: null },
    });
    void this.syncOpen();
  }

  close(): void {
    this.stopOpen?.();
    this.stopNavigation();
    this.set({ ...this.getState(), open: null });
    void this.refresh();
  }

  async respond(note: string | null): Promise<void> {
    const { open } = this.getState();
    if (!open || open.over || open.sending || open.alert.responded) return;
    const { id } = open.alert;
    this.patch({ sending: true, error: null });
    try {
      const alert = await confirmed(this.deps, (key) => this.deps.api.respond(id, note, key));
      if (!this.isOpen(id)) return;
      this.patch({ sending: false });
      await this.update(alert);
    } catch (error) {
      const result = actionError(error);
      if (!this.isOpen(id)) return;
      this.patch({ sending: false, error: result });
      void this.syncOpen();
    }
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
    if (!id || !this.running()) return;
    try {
      const alert = await this.deps.api.getAlert(id);
      if (!this.isOpen(id)) return;
      this.failures.open = 0;
      this.seenAt.open = this.deps.clock.now();
      if (alert.status === 'ended') return this.finish('ended', alert);
      this.patch({ connected: true });
      await this.update(alert);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (!this.isOpen(id)) return;
      // The same answer for "never existed" and "not for you any more".
      if (error.status === 404) return this.finish('no_access');
      this.failures.open++;
      this.patch({ connected: false });
      if (this.expired('open')) this.dropPosition();
    }
    if (!this.foreground || !this.running()) return;
    this.stopOpen?.();
    this.stopOpen = this.deps.clock.after(this.delay('open', alertTiming.openMs), () => void this.syncOpen());
  }

  private async update(alert: Alert): Promise<void> {
    const { open } = this.getState();
    if (!open || open.over || alert.id !== open.alert.id || alert.revision < open.alert.revision) return;
    const [item] = await this.locate([alert]);
    if (!item || !this.isOpen(alert.id) || this.getState().open?.over) return;
    this.patch(item);
    if (!this.getState().open?.navigating) return;
    if (alert.exact) this.deps.navigation.lead(alert.exact);
    else this.stopNavigation();
  }

  private finish(over: 'ended' | 'no_access', latest?: Alert): void {
    const { open, items } = this.getState();
    if (!open) return;
    this.stopOpen?.();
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
        connected: true,
        over,
      },
    });
  }

  private dropPosition(): void {
    const { open } = this.getState();
    if (!open) return;
    this.stopNavigation();
    this.patch({ alert: withoutPosition(open.alert), route: null });
  }

  private async locate(alerts: Alert[]): Promise<AlertItem[]> {
    const me = alerts.length > 0 ? await this.deps.location.current().catch(() => null) : null;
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
  private expired = (what: 'list' | 'open') =>
    this.deps.clock.now() - this.seenAt[what] >= alertTiming.forgetMs;
  private delay = (what: 'list' | 'open', ms: number) => Math.min(ms * 2 ** this.failures[what], alertTiming.maxMs);

  private stopTimers(): void {
    this.stopList?.();
    this.stopOpen?.();
    this.stopApproach?.();
  }
}
