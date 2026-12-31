import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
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

function Main({ services }: { services: Services }) {
  const [prefs, setPrefs] = useState<Prefs>({ locale: 'zh', onboarded: true, note: '' });
  const { open } = useStore(services.alerts);
  return (
    <StringsProvider value={zh}>
      <AppProvider value={{ services, prefs, onPrefs: (part) => setPrefs({ ...prefs, ...part }) }}>
        {open ? <AlertScreen open={open} /> : <Tabs />}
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
  await press(device, 'invite');
  expect(screen.getByText(zh.friends.warning)).toBeTruthy();
  expect(screen.queryByTestId('invite-code')).toBeNull();
  await press(device, 'make-code');
  expect(screen.getByTestId('invite-code')).toHaveTextContent(/^TEST-/);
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
