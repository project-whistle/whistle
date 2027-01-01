import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState, type ComponentProps } from 'react';
import { phone } from '../../test/fakes';
import { strings, StringsProvider } from '../i18n';
import type { Prefs } from '../prefs';
import type { Services } from '../core/buildServices';
import { AppProvider, useStore } from './AppContext';
import { AlertScreen } from './screens/AlertScreen';
import { Tabs } from './Tabs';

jest.useFakeTimers();

type Phone = Awaited<ReturnType<typeof phone>>;
const { zh } = strings;

function Main({ services, ...tabs }: { services: Services } & ComponentProps<typeof Tabs>) {
  const [prefs, setPrefs] = useState<Prefs>({ locale: 'zh', onboarded: true, note: '' });
  const { open } = useStore(services.alerts);
  return (
    <StringsProvider value={zh}>
      <AppProvider value={{ services, prefs, onPrefs: (part) => setPrefs({ ...prefs, ...part }) }}>
        {open ? <AlertScreen open={open} /> : <Tabs {...tabs} />}
      </AppProvider>
    </StringsProvider>
  );
}

/** Both clocks: the app's own and the one behind the screens. */
const pass = (device: Phone, ms: number) =>
  act(async () => {
    for (let done = 0; done < ms; done += 500) {
      await device.clock.advance(500);
      jest.advanceTimersByTime(500);
    }
  });

const open = async (scenario: Phone['world']['scenario'] = 'responders') => {
  const device = await phone({ scenario });
  await render(<Main services={device.services} />);
  await pass(device, 1_000);
  return device;
};
const press = async (device: Phone, id: string) => {
  await fireEvent.press(screen.getByTestId(id));
  await pass(device, 1_500);
};

it('answers a call from someone nearby, from the notice to the end', async () => {
  const device = await open();
  await device.backend.simulateAlert('help_now', false);
  await pass(device, 6_000);
  expect(screen.getByText('附近有人：快来救我')).toBeTruthy();
  // The notice does not take away the person's own buttons.
  expect(screen.getByTestId('call-help_now')).toBeTruthy();
  await press(device, 'open-alert');
  expect(screen.getByTestId('alert-approx')).toBeTruthy();
  expect(screen.getByText(zh.alert.stayBack)).toBeTruthy();
  expect(screen.queryByTestId('navigate')).toBeNull();
  await press(device, 'edit-note');
  await fireEvent.changeText(screen.getByTestId('note-field'), '一二三四五六七八九十一二三四五六七八九十多');
  expect(screen.getByTestId('save-note')).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId('note-field'), '护士');
  await press(device, 'save-note');
  await press(device, 'might-go');
  expect(device.requests.find((r) => r.path.endsWith('/responses'))!.body).toEqual({
    action: 'might_go',
    note: '护士',
  });
  expect(screen.getByTestId('alert-exact')).toBeTruthy();
  await press(device, 'navigate');
  expect(screen.getByText(zh.alert.navigating)).toBeTruthy();
  device.backend.endAlerts();
  await pass(device, 5_000);
  expect(screen.getByTestId('alert-ended')).toBeTruthy();
  expect(screen.queryByText(/英里/)).toBeNull();
  await press(device, 'alert-done');
  expect(screen.getByTestId('call-need_help')).toBeTruthy();
});

it('puts a notice away but keeps the call in the community tab', async () => {
  const device = await open();
  await device.backend.simulateAlert('need_help', false);
  await pass(device, 6_000);
  await press(device, 'hide-alert');
  expect(screen.queryByTestId('alert-notice')).toBeNull();
  await press(device, 'tab-community');
  expect(screen.getByTestId('alert-row')).toBeTruthy();
});

it('never gives a small number of people nearby', async () => {
  const device = await open('nobody');
  await press(device, 'tab-community');
  expect(screen.getByText(/不到 5 位/)).toBeTruthy();
  device.world.scenario = 'offline';
  await pass(device, 20_000);
  expect(screen.getByTestId('nearby')).toHaveTextContent(zh.common.noConnection);
});

it('warns when friends mode reaches nobody', async () => {
  const device = await open();
  await press(device, 'tab-settings');
  await press(device, 'open-notify');
  expect(screen.queryByTestId('notify-nobody')).toBeNull();
  await press(device, 'mode-A');
  expect(screen.getByText(zh.notify.nobody)).toBeTruthy();
  expect(device.services.settings.getState()!.mode).toBe('A');
});

it('says what a friend can see before a code is made', async () => {
  const device = await open();
  await press(device, 'tab-settings');
  await press(device, 'open-friends');
  await press(device, 'add');
  expect(screen.getByText(zh.friends.warning)).toBeTruthy();
  expect(device.requests.some((r) => r.path === '/friends/invites')).toBe(false);
  await press(device, 'add-face-to-face');
  expect(screen.getByTestId('invite-code')).toHaveTextContent(/^TEST-/);
  expect(screen.getByTestId('qr-code')).toBeTruthy();
  // Whoever scanned it shows up on the same page.
  await pass(device, 9_000);
  await press(device, 'accept-friend');
  expect(screen.getByTestId('friend-added')).toBeTruthy();
  expect(device.services.friends.getState().friends).toHaveLength(1);
});

it('sends one number from the contacts and never says who has an account', async () => {
  const device = await open();
  await press(device, 'tab-settings');
  await press(device, 'open-friends');
  const ask = async (name: string) => {
    await press(device, 'add');
    await press(device, 'add-by-contact');
    await fireEvent.changeText(screen.getByTestId('contact-search'), name);
    await press(device, 'contact');
    device.requests.length = 0;
    await press(device, 'send-to-contact');
    expect(screen.getByText(zh.addFriend.sentNote)).toBeTruthy();
    const sent = device.requests.filter((r) => r.method === 'POST');
    await press(device, 'contact-done');
    await press(device, 'back');
    return sent.map((r) => r.body);
  };
  expect(await ask('maya')).toEqual([{ phone: '+12125550101' }]);
  // Nobody with this number uses the app. It looks exactly the same.
  expect(await ask('0104')).toEqual([{ phone: '+12125550104' }]);
  await pass(device, 10_000);
  const { friends, requests } = device.services.friends.getState();
  expect(friends.map((f) => f.display_name)).toEqual(['Maya (test)']);
  expect(requests.map((r) => r.display_name)).toEqual(['+12125550104']);
});

it('asks a typed number the same way, but takes no real ones', async () => {
  const device = await open();
  await press(device, 'tab-settings');
  await press(device, 'open-friends');
  await press(device, 'add');
  await press(device, 'add-by-phone');
  const type = async (text: string) => {
    await fireEvent.changeText(screen.getByTestId('phone-field'), text);
    await press(device, 'phone-next');
  };
  await type('212 555 0101');
  expect(screen.getByTestId('phone-incomplete')).toBeTruthy();
  await type('+1 212 555 0200');
  expect(screen.getByTestId('phone-onlyTest')).toBeTruthy();
  await type('+1 (212) 555-0101');
  expect(screen.getByText('+1 212 555 0101')).toBeTruthy();
  device.requests.length = 0;
  await press(device, 'send-to-contact');
  expect(screen.getByTestId('contact-sent')).toBeTruthy();
  expect(device.requests.find((r) => r.method === 'POST')!.body).toEqual({ phone: '+12125550101' });
  // Whether or not they have the app, an invite can go to them as well.
  await press(device, 'share-invite');
  expect(device.share).toHaveBeenCalledTimes(1);
});

it('shares an invite, and makes a new one only after the last was sent', async () => {
  const device = await open();
  await press(device, 'tab-settings');
  await press(device, 'open-friends');
  await press(device, 'add');
  device.share.mockResolvedValueOnce(false);
  for (let i = 0; i < 3; i++) await press(device, 'share-invite');
  const codes = device.share.mock.calls.map(([message]) => /code=(TEST-\w+)/.exec(message)![1]);
  expect(codes[1]).toBe(codes[0]);
  expect(codes[2]).not.toBe(codes[0]);

  device.share.mockRejectedValueOnce(new Error('no sheet'));
  await press(device, 'share-invite');
  expect(screen.getByTestId('share-failed')).toBeTruthy();
});

it('fills in a scanned code but leaves the decision to the person', async () => {
  const device = await phone();
  const shown = jest.fn();
  await render(<Main services={device.services} scanned="TEST-1234" onShown={shown} />);
  await pass(device, 1_000);
  expect(shown).toHaveBeenCalled();
  expect(screen.getByText(zh.addFriend.scanned)).toBeTruthy();
  expect(screen.getByTestId('code-field').props.value).toBe('TEST-1234');
  expect(device.requests.some((r) => r.path === '/friends/requests' && r.method === 'POST')).toBe(false);
  await press(device, 'send-request');
  expect(device.requests.find((r) => r.method === 'POST')!.body).toEqual({ invite_code: 'TEST-1234' });
});

it('lets someone on the way whistle back, but only after they answered', async () => {
  const device = await open();
  await device.backend.simulateAlert('help_now', false);
  await pass(device, 6_000);
  await press(device, 'open-alert');
  expect(screen.queryByTestId('blow-whistle')).toBeNull();
  await press(device, 'might-go');
  await press(device, 'blow-whistle');
  expect(device.whistle.play).toHaveBeenCalledWith('coming', zh.whistle.sounds.coming.title);
  expect(screen.getByTestId('stop-whistle')).toBeTruthy();
  await pass(device, 60_000);
  expect(device.whistle.stop).not.toHaveBeenCalled();
  await press(device, 'stop-whistle');
  expect(screen.getByTestId('blow-whistle')).toBeTruthy();
  expect(device.whistle.stop).toHaveBeenCalled();
});

it('asks once more before a friend is removed', async () => {
  const device = await open();
  await device.backend.simulateAlert('need_help', true);
  device.backend.endAlerts();
  await press(device, 'tab-settings');
  await press(device, 'open-friends');
  await press(device, 'friend');
  await press(device, 'remove-friend');
  expect(device.services.friends.getState().friends).toHaveLength(1);
  await press(device, 'remove-friend-confirm');
  expect(device.services.friends.getState().friends).toHaveLength(0);
});
