import config from '../../app.config';
import { phone, PIN } from '../../test/fakes';
import { PinCheck } from './PinCheck';
import { codeFrom, inviteLink, SCHEME } from './inviteLink';

it('sounds until the call is closed, also while the phone is locked, and touches no network', async () => {
  const device = await phone();
  const { whistle } = device.services;
  await device.callForHelp();
  const before = device.requests.length;
  void whistle.blow('help', 'need_help', 'on');
  await device.clock.advance(100);
  expect(device.whistle.play).toHaveBeenCalledWith('need_help', null);
  expect(device.requests.length).toBe(before);
  device.services.setForeground(false);
  await device.clock.advance(10 * 60_000);
  expect(whistle.getState().sounding).not.toBeNull();
  device.services.setForeground(true);
  await device.enterPin(PIN);
  expect(whistle.getState().sounding).toBeNull();
  expect(device.whistle.stop).toHaveBeenCalled();
});

it('limits guesses of the PIN, also across a restart', async () => {
  const device = await phone();
  const guess = (pin: string) => device.services.whistle.stopWithPin(pin);
  for (let i = 0; i < 5; i++) expect(await guess('000000')).toBe('wrong');
  expect(await guess(PIN)).toBe('too_many');
  await device.relaunch();
  expect(await guess(PIN)).toBe('too_many');
  await device.clock.advance(60_000);
  expect(await guess(PIN)).toBeNull();
  // A new PIN counts as soon as the backend has it.
  await device.settle(device.help.savePin('246802', PIN));
  expect(await guess(PIN)).toBe('wrong');
  expect(await guess('246802')).toBeNull();
});

describe('on a phone that has never checked the PIN', () => {
  const start = async () => {
    const device = await phone();
    await PinCheck.forget(device.store);
    const guess = (pin: string) => device.settle(device.services.whistle.stopWithPin(pin));
    return { device, guess, sounding: () => device.services.whistle.getState().sounding !== null };
  };

  it('no PIN stops it during a call, but closing the call does', async () => {
    const { device, guess, sounding } = await start();
    await device.callForHelp();
    await device.services.whistle.blow('help', 'need_help', 'on');
    expect(await guess('000000')).toBe('close_call');
    expect(await guess(PIN)).toBe('close_call');
    expect(sounding()).toBe(true);
    await device.enterPin(PIN);
    expect(sounding()).toBe(false);
    // Now this phone knows it.
    expect(await guess('000000')).toBe('wrong');
  });

  it('the backend decides when no call is running', async () => {
    const { device, guess, sounding } = await start();
    device.world.scenario = 'rejected';
    await device.callForHelp();
    await device.services.whistle.blow('help', 'need_help', 'on');
    device.world.scenario = 'offline';
    expect(await guess(PIN)).toBe('unconfirmed');
    device.world.scenario = 'rejected';
    expect(await guess('000000')).toBe('wrong');
    expect(sounding()).toBe(true);
    expect(await guess(PIN)).toBeNull();
    expect(sounding()).toBe(false);
  });
});

it('of a helper stops when the call is over, even with the phone in a pocket', async () => {
  const device = await phone();
  const { whistle, alerts } = device.services;
  await device.backend.simulateAlert('help_now', false);
  await device.clock.advance(10_000);
  alerts.open(alerts.getState().items[0]!.alert.id);
  await device.clock.advance(1_000);
  await device.settle(alerts.respond(null));
  await whistle.blow('alert', 'coming', 'on');
  device.services.setForeground(false);
  await device.clock.advance(60_000);
  expect(whistle.getState().sounding).not.toBeNull();
  await device.backend.endAlerts();
  await device.clock.advance(20_000);
  expect(whistle.getState().sounding).toBeNull();
  // Then nothing keeps the app asking any longer.
  await device.clock.advance(5_000);
  const before = device.requests.length;
  await device.clock.advance(120_000);
  expect(device.requests).toHaveLength(before);
});

it('says when nobody else can hear it', async () => {
  const device = await phone();
  const { whistle } = device.services;
  const blow = () => whistle.blow('try', 'coming', 'on');
  device.whistle.play.mockResolvedValueOnce({ volume: 0.1, headphones: false });
  await blow();
  expect(whistle.getState()).toMatchObject({ sounding: { place: 'try' }, problem: { kind: 'quiet' } });
  device.whistle.play.mockResolvedValueOnce({ volume: 1, headphones: true });
  await blow();
  expect(whistle.getState()).toMatchObject({ sounding: { place: 'try' }, problem: { kind: 'headphones' } });
  device.whistle.play.mockRejectedValueOnce(new Error('no sound'));
  await blow();
  expect(whistle.getState()).toMatchObject({ sounding: null, problem: { kind: 'failed' } });
});

it('knows when it was stopped on the lock screen, and stops for an own call', async () => {
  const device = await phone();
  const { whistle } = device.services;
  await whistle.blow('try', 'coming', 'on');
  device.whistle.stopOutside();
  expect(whistle.getState().sounding).toBeNull();
  await whistle.blow('try', 'coming', 'on');
  device.help.press('help_now');
  expect(whistle.getState().sounding).toBeNull();
});

it('reads invite links of this app only', () => {
  expect(config.scheme).toBe(SCHEME);
  expect(codeFrom(inviteLink('Ab_9-xyz'))).toBe('Ab_9-xyz');
  expect(codeFrom('https://example.test/add?code=TEST-1234')).toBeNull();
  expect(codeFrom(`${SCHEME}://add?code=TEST-1234&then=accept`)).toBeNull();
  expect(codeFrom(`${SCHEME}://disarm?code=TEST-1234`)).toBeNull();
  expect(codeFrom(null)).toBeNull();
});
