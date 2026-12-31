import config from '../../app.config';
import { phone, PIN } from '../../test/fakes';
import { codeFrom, inviteLink, SCHEME } from './inviteLink';

it('keeps calling until the call is closed, and touches no network', async () => {
  const device = await phone();
  const { whistle } = device.services;
  await device.callForHelp();
  const before = device.requests.length;
  void whistle.blow('help');
  await device.clock.advance(100);
  expect(device.whistle.play).toHaveBeenCalledWith('call', 0);
  expect(device.requests.length).toBe(before);
  await device.clock.advance(60_000);
  expect(whistle.getState().sounding).not.toBeNull();
  await device.enterPin(PIN);
  expect(whistle.getState().sounding).toBeNull();
  expect(device.whistle.stop).toHaveBeenCalled();
});

it('says when the phone is turned down or cannot play', async () => {
  const device = await phone();
  const { whistle } = device.services;
  device.whistle.play.mockResolvedValueOnce(0.1);
  await whistle.blow('try');
  expect(whistle.getState()).toMatchObject({ sounding: { place: 'try' }, problem: { kind: 'quiet' } });
  device.whistle.play.mockRejectedValueOnce(new Error('no sound'));
  await whistle.blow('try');
  expect(whistle.getState()).toMatchObject({ sounding: null, problem: { kind: 'failed' } });
});

it('falls silent when the app is left, and when the person starts an own call', async () => {
  const device = await phone();
  const { whistle } = device.services;
  await whistle.blow('help');
  device.services.setForeground(false);
  expect(whistle.getState().sounding).toBeNull();
  device.services.setForeground(true);
  await whistle.blow('try');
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
