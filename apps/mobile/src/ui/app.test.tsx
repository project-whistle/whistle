import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useSyncExternalStore } from 'react';
import { phone, PIN } from '../../test/fakes';
import { locales, strings, StringsProvider } from '../i18n';
import { AppProvider } from './AppContext';
import { Help } from './Help';
import { NewPin } from './NewPin';
import { ChangePinScreen } from './screens/Settings';
import { WhistleScreen } from './screens/WhistleScreen';

jest.useFakeTimers();

type Phone = Awaited<ReturnType<typeof phone>>;
const { zh } = strings;

function Screen({ services }: { services: Phone['services'] }) {
  const controller = services.help;
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  return (
    <StringsProvider value={zh}>
      <AppProvider value={{ services, prefs: { locale: 'zh', onboarded: true, note: '' }, onPrefs: () => undefined }}>
      {state.phase === 'idle' ? (
        <WhistleScreen onPress={(level) => controller.press(level)} />
      ) : (
        <Help state={state} controller={controller} />
      )}
      </AppProvider>
    </StringsProvider>
  );
}

const pass = (device: Phone, ms: number) => act(() => device.clock.advance(ms));
const type = async (pin: string) => {
  for (const digit of pin) await fireEvent.press(screen.getByTestId(`pin-${digit}`));
};

const open = async (scenario: Phone['world']['scenario'] = 'responders') => {
  const device = await phone({ scenario });
  await render(<Screen services={device.services} />);
  return device;
};

it('goes from one press to a running call, saying only what is known', async () => {
  const device = await open();
  await fireEvent.press(screen.getByText('需要帮助'));
  expect(screen.getByText('现在取消，不需要密码')).toBeTruthy();
  await pass(device, 3_000);
  expect(screen.getByText('正在提交')).toBeTruthy();
  await pass(device, 1_000);
  expect(screen.getByText('还没有人响应')).toBeTruthy();
  expect(screen.queryByText(/正在录|已上传|已共享/)).toBeNull();
  await pass(device, 30_000);
  expect(screen.getByText('4 人响应')).toBeTruthy();
  expect(screen.getByText('3 人从北边过来，约 0.3 英里')).toBeTruthy();
  expect(screen.getByText('响应表示可能会来，不等于已经到场。')).toBeTruthy();
});

it('asks once more before a silent call makes a sound', async () => {
  const device = await open();
  await act(() => device.settle(device.services.settings.change({ silent: true })));
  await fireEvent.press(screen.getByText('需要帮助'));
  await pass(device, 5_000);
  await fireEvent.press(screen.getByTestId('blow-whistle'));
  expect(device.whistle.play).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('blow-whistle-confirm'));
  expect(device.whistle.play).toHaveBeenCalledWith('need_help', null);
});

it('needs the PIN to stop the whistle of a call, which goes on', async () => {
  const device = await open();
  await fireEvent.press(screen.getByText('需要帮助'));
  await pass(device, 5_000);
  await fireEvent.press(screen.getByTestId('blow-whistle'));
  await fireEvent.press(screen.getByTestId('stop-whistle'));
  await type('111111');
  await pass(device, 100);
  expect(screen.getByText(zh.pin.errors.wrong)).toBeTruthy();
  expect(device.whistle.stop).not.toHaveBeenCalled();
  // Works without a connection.
  device.world.scenario = 'offline';
  await type(PIN);
  await pass(device, 100);
  expect(device.whistle.stop).toHaveBeenCalled();
  expect(screen.getByTestId('active')).toBeTruthy();
  expect(screen.getByTestId('blow-whistle')).toBeTruthy();
});

it('does not let anyone silence the whistle by dismissing a failed call', async () => {
  const device = await open('rejected');
  await fireEvent.press(screen.getByText('需要帮助'));
  await pass(device, 5_000);
  await fireEvent.press(screen.getByTestId('blow-whistle'));
  await fireEvent.press(screen.getByTestId('dismiss-failure'));
  expect(screen.getByText(zh.whistle.pin.title)).toBeTruthy();
  expect(device.whistle.stop).not.toHaveBeenCalled();
});

it('can whistle while nobody could be told yet', async () => {
  const device = await open();
  device.world.scenario = 'offline';
  await fireEvent.press(screen.getByText('需要帮助'));
  await pass(device, 5_000);
  expect(screen.getByTestId('submitting')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('blow-whistle'));
  expect(device.whistle.play).toHaveBeenCalledWith('need_help', null);
});

it('says that nobody will receive a friends-only call without friends', async () => {
  const device = await open();
  await act(() => device.settle(device.services.settings.change({ mode: 'A' })));
  await fireEvent.press(screen.getByText('需要帮助'));
  await pass(device, 5_000);
  expect(screen.getByText(zh.active.noFriends)).toBeTruthy();
});

it('says that a missing location stops notifications', async () => {
  const device = await open('no_location');
  await fireEvent.press(screen.getByText('快来救我'));
  await pass(device, 5_000);
  expect(screen.getByText(zh.active.locating('missing'))).toBeTruthy();
  expect(screen.queryByText(zh.active.noFriends)).toBeNull();
  expect(screen.queryByText(zh.active.friendsOnly)).toBeNull();
});

it('never sounds like success while no position is accepted', async () => {
  const device = await open('location_refused');
  await fireEvent.press(screen.getByText('快来救我'));
  await pass(device, 7_000);
  expect(screen.getByText(zh.active.locating('refused'))).toBeTruthy();
  expect(screen.getByText(zh.active.notify.unconfirmed)).toBeTruthy();
  device.world.scenario = 'responders';
  await pass(device, 12_000);
  expect(screen.queryByTestId('no-location')).toBeNull();
  expect(screen.getByText(zh.active.locationFresh)).toBeTruthy();
  device.world.scenario = 'location_refused';
  await pass(device, 16_000);
  expect(screen.getByText(zh.active.locationUnconfirmed)).toBeTruthy();
});

it('goes on with the same call after an unclear result, and says so', async () => {
  const device = await open('offline');
  await fireEvent.press(screen.getByText('需要帮助'));
  await pass(device, 125_000);
  expect(screen.getByText(zh.failed.unknown.title)).toBeTruthy();
  device.world.scenario = 'responders';
  await fireEvent.press(screen.getByText(zh.failed.goOn));
  await pass(device, 3_000);
  expect(screen.getByTestId('active')).toBeTruthy();
  expect(new Set(device.creates().map((r) => r.idempotencyKey)).size).toBe(1);
});

it('keeps whistling when the call cannot be found any more, and does not call it closed', async () => {
  const device = await open();
  await fireEvent.press(screen.getByText('需要帮助'));
  await pass(device, 5_000);
  await fireEvent.press(screen.getByTestId('blow-whistle'));
  device.world.scenario = 'event_gone';
  await pass(device, 5_000);
  expect(screen.getByText(zh.failed.lost.title)).toBeTruthy();
  expect(device.whistle.stop).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('dismiss-failure'));
  expect(screen.getByText(zh.whistle.pin.title)).toBeTruthy();
});

it('sends a caller to closing when this phone cannot check the PIN', async () => {
  const device = await open();
  device.store.values.delete('pin-check');
  await fireEvent.press(screen.getByText('需要帮助'));
  await pass(device, 5_000);
  await fireEvent.press(screen.getByTestId('blow-whistle'));
  await fireEvent.press(screen.getByTestId('stop-whistle'));
  await type('111111');
  await pass(device, 100);
  expect(screen.getByText(zh.whistle.pin.closeCall)).toBeTruthy();
  expect(device.whistle.stop).not.toHaveBeenCalled();
});

it('goes back to the main screen after the right PIN', async () => {
  const device = await open();
  await fireEvent.press(screen.getByText('需要帮助'));
  await pass(device, 5_000);
  await fireEvent.press(screen.getByTestId('close-help'));
  await type(PIN);
  await pass(device, 1_000);
  expect(screen.getByText('快来救我')).toBeTruthy();
});

it('shows a wrong PIN without closing', async () => {
  const device = await open();
  await fireEvent.press(screen.getByText('需要帮助'));
  await pass(device, 5_000);
  await fireEvent.press(screen.getByTestId('close-help'));
  await type('000000');
  await pass(device, 1_000);
  expect(screen.getByText('密码不对，再试一次')).toBeTruthy();
});

it('needs the same new PIN twice', async () => {
  const onDone = jest.fn(async (_pin: string) => true);
  await render(
    <StringsProvider value={zh}>
      <NewPin title="标题" body="说明" onDone={onDone} />
    </StringsProvider>,
  );
  await type('111222');
  await type('111223');
  expect(screen.getByText(zh.setPin.mismatch)).toBeTruthy();
  expect(onDone).not.toHaveBeenCalled();
  await type('111222');
  await type('111222');
  expect(onDone).toHaveBeenCalledWith('111222');
});

it('says why the PIN was not changed', async () => {
  const onSave = jest.fn(async (_pin: string, _current: string) => 'wrong' as const);
  await render(
    <StringsProvider value={zh}>
      <ChangePinScreen onSave={onSave} onClose={() => undefined} />
    </StringsProvider>,
  );
  await type('000000');
  await type('111222');
  await type('111222');
  expect(onSave).toHaveBeenCalledWith('111222', '000000');
  expect(screen.getByText('没有更新')).toBeTruthy();
  expect(screen.getByText('现在的解除密码不对。')).toBeTruthy();
});

it('names every state of the position in both languages without sounding like success', () => {
  for (const issue of [null, 'missing', 'unconfirmed', 'refused'] as const) {
    expect(zh.active.locating(issue)).toMatch(/^求助已建立，附近通知尚未确认，正在尝试获取位置。/);
    expect(strings.en.active.locating(issue)).toMatch(/^Your call is set up\. It is not confirmed that anyone nearby was notified\./);
  }
});

it('has every text in every language', () => {
  const keys = (value: unknown): unknown =>
    typeof value === 'object' && value !== null
      ? Object.entries(value).map(([key, child]) => [key, keys(child)]).sort()
      : typeof value;
  const withoutPoints = ({ welcome: { points: _, ...welcome }, ...rest }: typeof zh) => ({ ...rest, welcome });
  for (const locale of locales) {
    const { points } = strings[locale].welcome;
    expect(points).toHaveLength(zh.welcome.points.length);
    expect(keys(withoutPoints(strings[locale]))).toEqual(keys(withoutPoints(zh)));
  }
  expect(JSON.stringify(strings.en)).not.toMatch(/[\u4e00-\u9fff]/);
});
