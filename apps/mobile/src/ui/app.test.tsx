import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useSyncExternalStore } from 'react';
import { DECOY, phone, REAL } from '../../test/fakes';
import type { HelpController } from '../core/HelpController';
import { strings, StringsProvider } from '../i18n';
import { Help } from './Help';
import { NewPins } from './NewPins';
import { ChangePinScreen } from './screens/Settings';
import { WhistleScreen } from './screens/WhistleScreen';

jest.useFakeTimers();

type Phone = Awaited<ReturnType<typeof phone>>;
const { zh } = strings;

function Screen({ controller }: { controller: HelpController }) {
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  return (
    <StringsProvider value={zh}>
      {state.phase === 'idle' ? (
        <WhistleScreen onPress={(level) => controller.press(level)} />
      ) : (
        <Help state={state} controller={controller} />
      )}
    </StringsProvider>
  );
}

const pass = (device: Phone, ms: number) => act(() => device.clock.advance(ms));
const type = async (pin: string) => {
  for (const digit of pin) await fireEvent.press(screen.getByTestId(`pin-${digit}`));
};

const open = async (scenario: Phone['world']['scenario'] = 'responders') => {
  const device = await phone({ scenario });
  await render(<Screen controller={device.help} />);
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
  expect(screen.queryByText(/录像|已上传|已共享/)).toBeNull();
  await pass(device, 30_000);
  expect(screen.getByText('4 人响应')).toBeTruthy();
  expect(screen.getByText('3 人从北边过来，约 0.3 英里')).toBeTruthy();
  expect(screen.getByText('响应表示可能会来，不等于已经到场。')).toBeTruthy();
});

it('says that nobody will receive a friends-only call without friends', async () => {
  const device = await open('no_friends');
  await fireEvent.press(screen.getByText('需要帮助'));
  await pass(device, 5_000);
  expect(screen.getByText(zh.active.noFriends)).toBeTruthy();
});

it('says that a missing location stops notifications', async () => {
  const device = await open('no_location');
  await fireEvent.press(screen.getByText('快来救我'));
  await pass(device, 5_000);
  expect(screen.getByText(zh.active.locationMissing)).toBeTruthy();
  expect(screen.queryByText(zh.active.noFriends)).toBeNull();
});

it('draws the same screens for the real and the decoy PIN, before and after a restart', async () => {
  const pictures = async (pin: string) => {
    const device = await open();
    await fireEvent.press(screen.getByText('需要帮助'));
    await pass(device, 5_000);
    await fireEvent.press(screen.getByTestId('close-help'));
    await type(pin);
    const seen: string[] = [];
    for (let i = 0; i < 20; i++) {
      seen.push(JSON.stringify(screen.toJSON()));
      await pass(device, 100);
    }
    await screen.unmount();
    await device.relaunch();
    await render(<Screen controller={device.help} />);
    await pass(device, 30_000);
    seen.push(JSON.stringify(screen.toJSON()));
    await screen.unmount();
    return seen;
  };
  expect(await pictures(DECOY)).toEqual(await pictures(REAL));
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

describe('choosing PINs', () => {
  const setup = async () => {
    const onDone = jest.fn(async (_pin: string, _decoy: string | null) => true);
    await render(
      <StringsProvider value={zh}>
        <NewPins title="标题" body="说明" onDone={onDone} />
      </StringsProvider>,
    );
    return onDone;
  };

  it('needs the same PIN twice and a different decoy', async () => {
    const onDone = await setup();
    await type('111222');
    await type('111223');
    expect(screen.getByText(zh.setPin.mismatch)).toBeTruthy();
    await type('111222');
    await type('111222');
    await type('111222');
    expect(screen.getByText(zh.setPin.same)).toBeTruthy();
    await type('333444');
    await type('333444');
    expect(onDone).toHaveBeenCalledWith('111222', '333444');
  });

  it('can skip the decoy', async () => {
    const onDone = await setup();
    await type('111222');
    await type('111222');
    await fireEvent.press(screen.getByTestId('skip-decoy'));
    expect(onDone).toHaveBeenCalledWith('111222', null);
  });
});

it('moves on after any current PIN and gives one plain failure at the end', async () => {
  await render(
    <StringsProvider value={zh}>
      <ChangePinScreen onCurrent={async () => undefined} onSave={async () => false} onClose={() => undefined} />
    </StringsProvider>,
  );
  await type('000000');
  await type('111222');
  await type('111222');
  await fireEvent.press(screen.getByTestId('skip-decoy'));
  expect(screen.getByText('没有更新')).toBeTruthy();
});

it('has every text in both languages', () => {
  const keys = (value: unknown): unknown =>
    typeof value === 'object' && value !== null
      ? Object.entries(value).map(([key, child]) => [key, keys(child)]).sort()
      : typeof value;
  const withoutPoints = ({ welcome: { points: _, ...welcome }, ...rest }: typeof zh) => ({ ...rest, welcome });
  expect(keys(withoutPoints(strings.en))).toEqual(keys(withoutPoints(zh)));
  expect(JSON.stringify(strings.en)).not.toMatch(/[\u4e00-\u9fff]/);
});
