import { DECOY, phone, REAL } from '../../test/fakes';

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
    const device = await phone({ scenario: 'no_friends' });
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

  it('comes back to a running event after a restart', async () => {
    const device = await phone();
    await device.callForHelp();
    await device.relaunch();
    expect(phase(device)).toBe('active');
  });

  it('stops asking for status in the background', async () => {
    const device = await phone();
    await device.callForHelp();
    device.help.setForeground(false);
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
  it('looks exactly the same for the real and the decoy PIN, at every moment', async () => {
    const trace = async (pin: string) => {
      const device = await phone();
      await device.callForHelp();
      const seen: string[] = [];
      device.help.subscribe(() => seen.push(`${device.clock.now()} ${JSON.stringify(device.help.getState())}`));
      device.help.openDisarm();
      void device.help.submitPin(pin);
      await device.clock.advance(120_000);
      return { seen, running: (await device.backend.truth()).running, sirenStops: device.siren.stop.mock.calls.length };
    };
    const real = await trace(REAL);
    const decoy = await trace(DECOY);
    expect(real.running).toBe(false);
    expect(decoy.running).toBe(true);
    expect(decoy.seen).toEqual(real.seen);
    expect(decoy.sirenStops).toBe(real.sirenStops);
    expect(real.seen.at(-1)).toContain('"phase":"idle"');
  });

  it('also looks the same when a status update lands during the PIN check', async () => {
    const times = await Promise.all(
      [REAL, DECOY].map(async (pin) => {
        const device = await phone();
        await device.callForHelp();
        // 300 ms before the next status request goes out.
        await device.clock.advance(3_000 - 1_300 - 300);
        const start = device.clock.now();
        device.help.openDisarm();
        void device.help.submitPin(pin);
        let closedAfter = -1;
        device.help.subscribe(() => {
          if (phase(device) === 'idle' && closedAfter < 0) closedAfter = device.clock.now() - start;
        });
        await device.clock.advance(10_000);
        return closedAfter;
      }),
    );
    expect(times[0]).toBeGreaterThan(0);
    expect(times[0]).toBe(times[1]);
  });

  it('refuses a wrong PIN and stays open', async () => {
    const device = await phone();
    await device.callForHelp();
    await device.enterPin('000000');
    expect(device.help.getState()).toMatchObject({ phase: 'active', disarm: { step: 'entering', error: 'wrong' } });
  });

  it('gives both PINs the same message when offline', async () => {
    for (const pin of [REAL, DECOY]) {
      const device = await phone();
      await device.callForHelp();
      device.world.scenario = 'offline';
      device.help.openDisarm();
      void device.help.submitPin(pin);
      await device.clock.advance(10_000);
      expect(device.help.getState()).toMatchObject({
        phase: 'active',
        disarm: { step: 'entering', error: 'unconfirmed' },
      });
    }
  });

  it('limits guesses', async () => {
    const device = await phone();
    await device.callForHelp();
    for (let i = 0; i < 6; i++) {
      void device.help.submitPin('000000');
      await device.enterPin('000000');
    }
    expect(device.help.getState()).toMatchObject({ disarm: { error: 'too_many' } });
  });
});

describe('after the decoy PIN', () => {
  const closedWithDecoy = async () => {
    const device = await phone();
    await device.callForHelp();
    await device.enterPin(DECOY);
    expect(phase(device)).toBe('idle');
    return device;
  };

  it('shows the normal screen after a restart, a resume and a reconnect', async () => {
    const device = await closedWithDecoy();
    const seen: string[] = [];
    await device.relaunch();
    device.help.subscribe(() => seen.push(phase(device)));
    device.help.setForeground(false);
    await device.clock.advance(5_000);
    device.help.setForeground(true);
    await device.clock.advance(60_000);
    device.world.scenario = 'offline';
    await device.relaunch();
    await device.clock.advance(60_000);
    device.world.scenario = 'responders';
    await device.clock.advance(60_000);
    expect(phase(device)).toBe('idle');
    expect(seen).toEqual([]);
    expect((await device.backend.truth()).running).toBe(true);
  });

  it('keeps sending the position', async () => {
    const device = await closedWithDecoy();
    await device.relaunch();
    device.requests.length = 0;
    await device.clock.advance(46_000);
    expect(device.requests.filter((r) => r.path.endsWith('/location'))).toHaveLength(3);
  });

  it('stores the event id only', async () => {
    const device = await closedWithDecoy();
    const saved = device.store.values.get('closed_event');
    expect(saved).toMatch(/^id-\d+$/);
  });

  it('reconnects to the same event when help is pressed again', async () => {
    const device = await closedWithDecoy();
    await device.relaunch();
    device.requests.length = 0;
    device.help.press('need_help');
    await device.clock.advance(5_000);
    expect(phase(device)).toBe('active');
    expect(device.creates()).toHaveLength(0);
  });

  it('ends for real when the real PIN is entered in settings', async () => {
    const device = await closedWithDecoy();
    void device.help.confirmCurrentPin(REAL);
    await device.clock.advance(2_000);
    expect((await device.backend.truth()).running).toBe(false);
    expect(device.help.inspect().maskedEventId).toBeNull();
    const saved = device.help.savePins({ current: REAL, pin: '112233', decoy: null });
    await device.clock.advance(1_000);
    expect(await saved).toBe(true);
  });

  it('gives a plain failure when the decoy or a wrong PIN is used in settings', async () => {
    for (const pin of [DECOY, '000000']) {
      const device = await closedWithDecoy();
      void device.help.confirmCurrentPin(pin);
      await device.clock.advance(2_000);
      const saved = device.help.savePins({ current: pin, pin: '112233', decoy: null });
      await device.clock.advance(1_000);
      expect(await saved).toBe(false);
      expect(phase(device)).toBe('idle');
      expect((await device.backend.truth()).running).toBe(true);
    }
  });
});

it('starts fresh after the real PIN', async () => {
  const device = await phone();
  await device.callForHelp();
  await device.enterPin(REAL);
  await device.clock.advance(1_000);
  await device.relaunch();
  expect(phase(device)).toBe('idle');
  expect(device.store.values.has('closed_event')).toBe(false);
  await device.callForHelp();
  expect(phase(device)).toBe('active');
  expect(device.creates()).toHaveLength(2);
});
