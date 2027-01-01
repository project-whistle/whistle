import { phone } from '../../test/fakes';
import { asAlert } from '../api/decode';
import type { Level } from '../domain/types';

type Phone = Awaited<ReturnType<typeof phone>>;
const open = (device: Phone) => device.services.alerts.getState().open;
const sent = (device: Phone, ending: string) =>
  device.requests.filter((r) => r.method !== 'GET' && r.path.endsWith(ending));

async function alerted({ friend = false, level = 'help_now' as Level } = {}) {
  const device = await phone();
  await device.backend.simulateAlert(level, friend);
  await device.clock.advance(6_000);
  const [item] = device.services.alerts.getState().items;
  if (!item) throw new Error('No alert arrived');
  device.services.alerts.open(item.alert.id);
  await device.clock.advance(1_000);
  return device;
}

describe('a call from a stranger', () => {
  it('shows a rough area until this person responds', async () => {
    const device = await alerted();
    expect(open(device)).toMatchObject({
      alert: { viewer: 'notified', exact: null, friend_name: null, approx: { precision_m: 450 } },
      route: { towards: 'NE' },
    });
    await device.settle(device.services.alerts.respond('护士'));
    expect(sent(device, '/responses')[0]!.body).toEqual({ action: 'might_go', note: '护士' });
    expect(open(device)!.alert).toMatchObject({ responded: true, viewer: 'responded' });
    expect(open(device)!.alert.exact).not.toBeNull();
  });

  it('does not say "responded" before the backend confirmed it, and retries with one key', async () => {
    const device = await alerted();
    device.world.scenario = 'offline';
    void device.services.alerts.respond(null);
    await device.clock.advance(60_000);
    expect(open(device)).toMatchObject({ alert: { responded: false }, sending: false, error: 'unconfirmed' });
    const keys = sent(device, '/responses').map((r) => r.idempotencyKey);
    expect(keys).toHaveLength(3);
    expect(new Set(keys).size).toBe(1);
  });

  it('clears every position when it ends, and stops leading there', async () => {
    const device = await alerted();
    await device.settle(device.services.alerts.respond(null));
    device.services.alerts.startNavigation();
    await device.clock.advance(10_000);
    expect(open(device)!.navigating).toBe(true);
    device.backend.endAlerts();
    await device.clock.advance(5_000);
    expect(open(device)).toMatchObject({
      over: 'ended',
      navigating: false,
      route: null,
      alert: { approx: null, exact: null },
    });
    expect(device.services.alerts.getState().items).toHaveLength(0);
    const reports = sent(device, '/approach').length;
    await device.clock.advance(60_000);
    expect(sent(device, '/approach')).toHaveLength(reports);
  });

  it('forgets the position after a minute without a connection', async () => {
    const device = await alerted();
    await device.settle(device.services.alerts.respond(null));
    device.world.scenario = 'offline';
    await device.clock.advance(20_000);
    expect(open(device)).toMatchObject({ connected: false });
    expect(open(device)!.alert.exact).not.toBeNull();
    await device.clock.advance(120_000);
    expect(open(device)).toMatchObject({ connected: false, route: null, alert: { exact: null, approx: null } });
    expect(device.services.alerts.getState().items).toHaveLength(0);
  });

  it('tells only a direction and a distance on the way there', async () => {
    const device = await alerted();
    device.services.alerts.startNavigation();
    expect(open(device)!.navigating).toBe(false);
    await device.settle(device.services.alerts.respond(null));
    device.services.alerts.startNavigation();
    await device.clock.advance(90_000);
    const bodies = sent(device, '/approach').map((r) => r.body as { from: string; distance_mi: number });
    expect(bodies[0]).toEqual({ from: 'SW', distance_mi: 0.4 });
    expect(bodies.at(-1)!.distance_mi).toBe(0);
    expect(open(device)!.route!.miles).toBe(0);
  });

  it('stops asking in the background', async () => {
    const device = await alerted();
    await device.settle(device.services.alerts.respond(null));
    device.services.alerts.startNavigation();
    device.services.setForeground(false);
    await device.clock.advance(5_000);
    const before = device.requests.length;
    await device.clock.advance(120_000);
    expect(device.requests).toHaveLength(before);
  });

  it('saves no position on the phone', async () => {
    const device = await alerted();
    await device.settle(device.services.alerts.respond(null));
    expect([...device.store.values.values()].join()).not.toMatch(/lat|lng|0\.0042/);
  });
});

describe('a position that this person may no longer see', () => {
  const shown = (device: Phone) => {
    const { open: now, items } = device.services.alerts.getState();
    const all = [...(now ? [now] : []), ...items];
    return all.some(({ alert, route }) => alert.exact || alert.approx || route);
  };
  /** Keeps back the answers to some requests, as a slow network would. */
  const hold = (device: Phone, which: (path: string) => boolean) => {
    const send = device.backend.send.bind(device.backend);
    const waiting: (() => void)[] = [];
    const spy = jest.spyOn(device.backend, 'send').mockImplementation(async (request) => {
      const answer = await send(request);
      if (which(request.path)) await new Promise<void>((go) => waiting.push(go));
      return answer;
    });
    return {
      waiting,
      async release() {
        spy.mockRestore();
        waiting.forEach((go) => go());
        await device.clock.advance(0);
      },
    };
  };
  const responded = async () => {
    const device = await alerted();
    await device.settle(device.services.alerts.respond(null));
    device.services.alerts.startNavigation();
    expect(shown(device)).toBe(true);
    return device;
  };

  it('goes at once when signed out, together with the directions', async () => {
    const device = await responded();
    device.world.scenario = 'signed_out';
    await device.clock.advance(6_000);
    expect(shown(device)).toBe(false);
    expect(open(device)).toMatchObject({ navigating: false, connected: false, over: null });
    // And comes back once the backend says so again.
    device.world.scenario = 'responders';
    await device.clock.advance(30_000);
    expect(open(device)).toMatchObject({ connected: true, navigating: false });
    expect(open(device)!.alert.exact).not.toBeNull();
  });

  it('is not brought back by an answer from before', async () => {
    const device = await responded();
    const { id } = open(device)!.alert;
    const late = hold(device, (path) => path === '/alerts' || path === `/events/${id}`);
    await device.clock.advance(6_000);
    expect(late.waiting.length).toBeGreaterThanOrEqual(2);
    // Meanwhile the app goes to the background and comes back without a connection.
    device.services.setForeground(false);
    expect(shown(device)).toBe(false);
    device.world.scenario = 'offline';
    device.services.setForeground(true);
    await late.release();
    await device.clock.advance(3_000);
    expect(shown(device)).toBe(false);
  });

  it('stays away after the end, whatever arrives late', async () => {
    const device = await responded();
    const late = hold(device, (path) => path === '/alerts');
    await device.clock.advance(5_000);
    expect(late.waiting).not.toHaveLength(0);
    await device.backend.endAlerts();
    await device.clock.advance(4_000);
    expect(open(device)).toMatchObject({ over: 'ended' });
    await late.release();
    expect(shown(device)).toBe(false);
  });

  it('is hidden in the background, and confirmed before it is shown again', async () => {
    const device = await responded();
    device.services.setForeground(false);
    expect(shown(device)).toBe(false);
    device.services.setForeground(true);
    expect(open(device)).toMatchObject({ checking: true, navigating: true });
    expect(shown(device)).toBe(false);
    await device.clock.advance(1_000);
    expect(open(device)).toMatchObject({ checking: false, navigating: true, connected: true });
    expect(shown(device)).toBe(true);
  });

  it('does not come back when the access ended in the meantime', async () => {
    const device = await responded();
    device.services.setForeground(false);
    device.world.scenario = 'event_gone';
    device.services.setForeground(true);
    await device.clock.advance(1_000);
    expect(open(device)).toMatchObject({ over: 'no_access', navigating: false });
    expect(shown(device)).toBe(false);
  });

  it('is gone after a minute, also with a clock that is set back, and with an answer that hangs', async () => {
    const device = await responded();
    device.clock.wrongBy = -24 * 3600_000;
    const never = hold(device, () => true);
    await device.clock.advance(61_000);
    expect(shown(device)).toBe(false);
    expect(open(device)).toMatchObject({ navigating: false });
    // The app goes on asking by itself.
    await never.release();
    await device.clock.advance(40_000);
    expect(shown(device)).toBe(true);
  });

  it('is not replaced by an older answer that arrives last', async () => {
    const device = await alerted();
    const { id } = open(device)!.alert;
    const late = hold(device, (path) => path === `/events/${id}`);
    await device.clock.advance(3_500);
    expect(late.waiting).toHaveLength(1);
    await device.settle(device.services.alerts.respond(null));
    expect(open(device)!.alert).toMatchObject({ responded: true });
    await late.release();
    expect(open(device)!.alert).toMatchObject({ responded: true, viewer: 'responded' });
  });

  it('sends nothing when an answer arrives in the background', async () => {
    const device = await alerted();
    const late = hold(device, (path) => path.endsWith('/responses'));
    void device.services.alerts.respond(null);
    await device.clock.advance(1_000);
    device.services.setForeground(false);
    await late.release();
    const before = device.requests.length;
    await device.clock.advance(120_000);
    expect(device.requests).toHaveLength(before);
    expect(shown(device)).toBe(false);
    device.services.setForeground(true);
    await device.clock.advance(1_000);
    expect(open(device)).toMatchObject({ sending: false, alert: { responded: true } });
  });
});

it('gives no direction when this phone does not know where it is itself', async () => {
  const device = await alerted();
  device.world.scenario = 'no_location';
  await device.clock.advance(4_000);
  expect(open(device)).toMatchObject({ route: null, connected: true });
  expect(open(device)!.alert.approx).not.toBeNull();
});

it('shows the exact place of a friend right away, with the name', async () => {
  const device = await alerted({ friend: true });
  expect(open(device)!.alert).toMatchObject({ viewer: 'friend', friend_name: 'Alex (test)', responded: false });
  expect(open(device)!.alert.exact).not.toBeNull();
});

it('closes the call of a friend who is blocked meanwhile', async () => {
  const device = await alerted({ friend: true });
  await device.settle(device.services.friends.refresh());
  const { id } = device.services.friends.getState().friends[0]!;
  await device.settle(device.services.friends.change(id, { blocked: true }));
  expect(open(device)).toMatchObject({ over: 'no_access', alert: { exact: null, approx: null } });
});

it('gets nothing when alerts are turned off', async () => {
  const device = await phone();
  await device.settle(device.services.settings.change({ receive_alerts: false }));
  await device.backend.simulateAlert('help_now', false);
  await device.clock.advance(20_000);
  expect(device.services.alerts.getState().items).toHaveLength(0);
});

it('drops what this viewer may not see, even if a reply contains it', () => {
  const view = {
    id: 'a',
    level: 'help_now',
    status: 'active',
    started_at: '2026-01-01T00:00:00Z',
    revision: 1,
    responder_count: 0,
    viewer: 'notified',
    responded: false,
    friend_profile: { display_name: 'Alex (test)' },
    approx_location: { cell_id: 'x', lat: 0, lng: 0, precision_m: 450 },
    exact_location: { lat: 1, lng: 1 },
  };
  expect(asAlert(view)).toMatchObject({ exact: null, friend_name: null, approx: { lat: 0 } });
  expect(asAlert({ ...view, viewer: 'responded' }).exact).toEqual({ lat: 1, lng: 1 });
  expect(asAlert({ ...view, viewer: 'friend', status: 'ended' })).toMatchObject({ exact: null, approx: null });
});
