import { phone, PIN } from '../../test/fakes';

const phase = (device: Awaited<ReturnType<typeof phone>>) => device.help.getState().phase;

describe('asking for help', () => {
  it('sends nothing before the countdown ends', async () => {
    const device = await phone();
    device.help.press('help_now');
    await device.clock.advance(2_999);
    expect(device.creates()).toHaveLength(0);
    await device.clock.advance(1);
    expect(device.creates()).toHaveLength(1);
    expect(device.creates()[0]!.body).toMatchObject({ level: 'help_now', mode: 'B' });
  });

  it('sends nothing at all when cancelled', async () => {
    const device = await phone();
    device.help.press('need_help');
    await device.clock.advance(2_900);
    device.help.cancel();
    await device.clock.advance(60_000);
    expect(phase(device)).toBe('idle');
    expect(device.creates()).toHaveLength(0);
  });

  it('asks again when the phone slept through the countdown', async () => {
    const device = await phone();
    device.help.press('need_help');
    device.clock.sleep(60_000);
    await device.clock.advance(0);
    expect(device.help.getState()).toMatchObject({ phase: 'failed', reason: 'expired' });
    expect(device.creates()).toHaveLength(0);
  });

  it('shows responders and a widening range as they come in', async () => {
    const device = await phone();
    await device.callForHelp();
    expect(device.help.getState()).toMatchObject({ phase: 'active', event: { responder_count: 0, radius_mi: 0.5 } });
    await device.clock.advance(30_000);
    expect(device.help.getState()).toMatchObject({
      event: {
        responder_count: 4,
        notification_state: 'accepted',
        approach: [
          { from: 'N', distance_mi: 0.3, count: 3 },
          { from: 'E', distance_mi: 0.2, count: 1 },
        ],
      },
    });
  });

  it('retries a lost reply with the same key and body, and ends up with one event', async () => {
    const device = await phone({ scenario: 'reply_lost' });
    device.help.press('need_help');
    await device.clock.advance(5_500);
    expect(device.help.getState()).toMatchObject({ phase: 'submitting', problem: 'timeout' });
    await device.clock.advance(15_000);
    expect(phase(device)).toBe('active');
    const creates = device.creates();
    expect(creates).toHaveLength(3);
    expect(new Set(creates.map((r) => r.idempotencyKey)).size).toBe(1);
    expect(creates[1]!.body).toEqual(creates[0]!.body);
  });

  it('never claims success offline, and says so when it gives up', async () => {
    const device = await phone({ scenario: 'offline' });
    await device.callForHelp();
    expect(device.help.getState()).toMatchObject({ phase: 'submitting', problem: 'offline' });
    await device.clock.advance(120_000);
    expect(device.help.getState()).toMatchObject({ phase: 'failed', reason: 'unknown' });
  });

  it('looks for a running event before trying again after an unclear result', async () => {
    const device = await phone({ scenario: 'reply_lost' });
    device.help.press('need_help');
    await device.clock.advance(4_000);
    device.world.scenario = 'offline';
    await device.clock.advance(125_000);
    expect(phase(device)).toBe('failed');
    device.world.scenario = 'responders';
    const before = device.creates().length;
    device.help.retry();
    await device.clock.advance(1_000);
    expect(phase(device)).toBe('active');
    expect(device.creates()).toHaveLength(before);
  });

  const HOURS = 3600_000;
  const offsets = [2 * 60_000, -2 * 60_000, 24 * HOURS, -24 * HOURS];

  it.each(offsets)('creates a call with a clock that is wrong by %d ms', async (wrongBy) => {
    const device = await phone();
    device.clock.wrongBy = wrongBy;
    await device.callForHelp();
    expect(device.creates()).toHaveLength(1);
    // The backend takes the call but not the position, and that stays visible.
    expect(device.help.getState()).toMatchObject({
      phase: 'active',
      locationIssue: 'refused',
      event: { location_status: 'unavailable' },
    });
    device.clock.wrongBy = 0;
    await device.clock.advance(20_000);
    expect(device.help.getState()).toMatchObject({ locationIssue: null, event: { location_status: 'fresh' } });
  });

  it.each(offsets)('tries for two minutes when the clock changes by %d ms on the way', async (wrongBy) => {
    const device = await phone({ scenario: 'offline' });
    await device.callForHelp();
    device.clock.wrongBy = wrongBy;
    await device.clock.advance(100_000);
    expect(phase(device)).toBe('submitting');
    await device.clock.advance(20_000);
    expect(device.help.getState()).toMatchObject({ phase: 'failed', reason: 'unknown' });
    const creates = device.creates();
    expect(new Set(creates.map((r) => r.idempotencyKey)).size).toBe(1);
    expect(new Set(creates.map((r) => JSON.stringify(r.body))).size).toBe(1);
  });

  it('is not put off by a clock that changes during the countdown', async () => {
    const device = await phone();
    device.help.press('need_help');
    device.clock.wrongBy = 24 * HOURS;
    await device.clock.advance(5_000);
    expect(phase(device)).toBe('active');
  });

  describe('when the backend speaks of a running call that it cannot find', () => {
    const contradict = async () => {
      const device = await phone();
      const send = device.backend.send.bind(device.backend);
      const refusal = { status: 409, body: { error: { code: 'ACTIVE_EVENT_EXISTS' } } };
      const spy = jest
        .spyOn(device.backend, 'send')
        .mockImplementation(async (r) => (r.method === 'POST' && r.path === '/events' ? refusal : send(r)));
      return { device, recover: () => spy.mockRestore() };
    };

    it('asks slowly with the same request, says so, and gives up', async () => {
      const { device } = await contradict();
      await device.callForHelp();
      expect(device.help.getState()).toMatchObject({ phase: 'submitting', problem: 'contradiction' });
      await device.clock.advance(120_000);
      expect(device.help.getState()).toMatchObject({ phase: 'failed', reason: 'unknown' });
      const creates = device.creates();
      expect(creates.length).toBeLessThan(30);
      expect(new Set(creates.map((r) => r.idempotencyKey)).size).toBe(1);
      expect(new Set(creates.map((r) => JSON.stringify(r.body))).size).toBe(1);
    });

    it('gets through once the backend has sorted itself out', async () => {
      const { device, recover } = await contradict();
      await device.callForHelp();
      recover();
      await device.clock.advance(10_000);
      expect(phase(device)).toBe('active');
    });
  });

  it('reports a refusal as a failure', async () => {
    const device = await phone({ scenario: 'rejected' });
    await device.callForHelp();
    expect(device.help.getState()).toMatchObject({ phase: 'failed', reason: 'rejected' });
  });

  it('calls for help without a position, and notifies nobody', async () => {
    const device = await phone({ scenario: 'no_location' });
    await device.callForHelp();
    expect(device.creates()[0]!.body).toMatchObject({ location: null });
    expect(device.help.getState()).toMatchObject({
      event: { location_status: 'unavailable', notification_state: 'unconfirmed', radius_mi: null },
    });
  });

  it('keeps friends-only when there are no friends', async () => {
    const device = await phone();
    await device.settle(device.services.settings.change({ mode: 'A' }));
    await device.callForHelp();
    await device.clock.advance(60_000);
    expect(device.creates()[0]!.body).toMatchObject({ mode: 'A' });
    expect(device.help.getState()).toMatchObject({ event: { radius_mi: null, responder_count: 0 } });
  });

  it('marks the status as old when the connection drops, then recovers', async () => {
    const device = await phone();
    await device.callForHelp();
    device.world.scenario = 'offline';
    await device.clock.advance(5_000);
    expect(device.help.getState()).toMatchObject({ phase: 'active', connected: false });
    device.world.scenario = 'responders';
    await device.clock.advance(20_000);
    expect(device.help.getState()).toMatchObject({ phase: 'active', connected: true });
  });

  it.each([
    ['unavailable', 'unavailable', 3],
    ['rate_limited', 'busy', 2],
  ] as const)('gets through %s with one key', async (scenario, problem, times) => {
    const device = await phone({ scenario });
    device.help.press('need_help');
    await device.clock.advance(4_000);
    expect(device.help.getState()).toMatchObject({ phase: 'submitting', problem });
    await device.clock.advance(15_000);
    expect(phase(device)).toBe('active');
    expect(device.creates()).toHaveLength(times);
    expect(new Set(device.creates().map((r) => r.idempotencyKey)).size).toBe(1);
  });

  it('comes back to a running event after a restart', async () => {
    const device = await phone();
    await device.callForHelp();
    await device.relaunch();
    expect(phase(device)).toBe('active');
  });

  it('stops asking for status in the background', async () => {
    const device = await phone();
    await device.callForHelp();
    device.services.setForeground(false);
    await device.clock.advance(4_000);
    const reads = () => device.requests.filter((r) => r.method === 'GET').length;
    const before = reads();
    await device.clock.advance(60_000);
    expect(reads()).toBe(before);
    device.help.setForeground(true);
    await device.clock.advance(4_000);
    expect(reads()).toBeGreaterThan(before);
  });
});

describe('closing', () => {
  it('ends the event with the right PIN, and stays closed after a restart', async () => {
    const device = await phone();
    await device.callForHelp();
    await device.enterPin(PIN);
    expect(phase(device)).toBe('idle');
    expect((await device.backend.truth()).running).toBe(false);
    expect(device.siren.stop).toHaveBeenCalledTimes(1);
    await device.relaunch();
    expect(phase(device)).toBe('idle');
    await device.callForHelp();
    expect(phase(device)).toBe('active');
    expect(device.creates()).toHaveLength(2);
  });

  it('refuses a wrong PIN and keeps calling', async () => {
    const device = await phone();
    await device.callForHelp();
    await device.enterPin('000000');
    expect(device.help.getState()).toMatchObject({ phase: 'active', disarm: { step: 'entering', error: 'wrong' } });
    expect((await device.backend.truth()).running).toBe(true);
  });

  it('does not claim to be closed when offline', async () => {
    const device = await phone();
    await device.callForHelp();
    device.world.scenario = 'offline';
    device.help.openDisarm();
    void device.help.submitPin(PIN);
    await device.clock.advance(10_000);
    expect(device.help.getState()).toMatchObject({
      phase: 'active',
      disarm: { step: 'entering', error: 'unconfirmed' },
    });
  });

  it('limits guesses', async () => {
    const device = await phone();
    await device.callForHelp();
    for (let i = 0; i < 6; i++) await device.enterPin('000000');
    expect(device.help.getState()).toMatchObject({ disarm: { error: 'too_many' } });
  });

  it('sends the position while calling, and stops once closed', async () => {
    const device = await phone();
    await device.callForHelp();
    const sent = () => device.requests.filter((r) => r.path.endsWith('/location')).length;
    await device.clock.advance(46_000);
    expect(sent()).toBe(3);
    await device.enterPin(PIN);
    await device.clock.advance(60_000);
    expect(sent()).toBe(3);
  });
});

describe('sending the position', () => {
  const sent = (device: Awaited<ReturnType<typeof phone>>) =>
    device.requests.filter((r) => r.path.endsWith('/location')).map((r) => (r.body as { seq: number }).seq);

  it('keeps counting up after a restart with the clock set back', async () => {
    const device = await phone();
    device.clock.wrongBy = 4_000;
    await device.callForHelp();
    await device.clock.advance(16_000);
    device.clock.wrongBy = -50_000;
    await device.relaunch();
    await device.clock.advance(31_000);
    const numbers = sent(device);
    expect(numbers).toHaveLength(3);
    expect(numbers).toEqual([...new Set(numbers)].sort((a, b) => a - b));
    expect(device.help.getState()).toMatchObject({ phase: 'active', locationIssue: null });
  });

  it('says when the newest position is not confirmed, until one is', async () => {
    const device = await phone();
    await device.callForHelp();
    device.world.scenario = 'offline';
    await device.clock.advance(15_000);
    expect(device.help.getState()).toMatchObject({ locationIssue: 'unconfirmed' });
    device.world.scenario = 'responders';
    await device.clock.advance(30_000);
    expect(device.help.getState()).toMatchObject({ locationIssue: null });
  });

  it('does not wait when the call went out without one', async () => {
    const device = await phone({ scenario: 'no_location' });
    await device.callForHelp();
    device.world.scenario = 'responders';
    await device.clock.advance(15_000);
    await device.relaunch();
    expect(device.help.getState()).toMatchObject({ event: { location_status: 'fresh' } });
  });
});

describe('changing the PIN', () => {
  const change = async (device: Awaited<ReturnType<typeof phone>>, current: string) => {
    const result = device.help.savePin('112233', current);
    await device.clock.advance(1_000);
    return result;
  };

  it('needs the current PIN, and then only the new one works', async () => {
    const device = await phone();
    expect(await change(device, '000000')).toBe('wrong');
    expect(await change(device, PIN)).toBeNull();
    await device.callForHelp();
    await device.enterPin(PIN);
    expect(phase(device)).toBe('active');
    await device.enterPin('112233');
    expect(phase(device)).toBe('idle');
  });

  it('reports a missing connection', async () => {
    const device = await phone();
    device.world.scenario = 'offline';
    expect(await change(device, PIN)).toBe('unconfirmed');
  });
});
