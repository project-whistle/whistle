import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Locale } from '../i18n';
import { faults, scenarios, type Scenario, type World } from '../mock/scenarios';
import { Button, Page, Txt } from '../ui/parts';
import { color, radius, space } from '../ui/theme';
import type { DevBackend } from './DevBackend';

const text = {
  zh: {
    title: '开发面板',
    note: '只在开发版里有，正式版不包含。',
    truth: '真实情况',
    running: (n: number) => `后台有求助在进行，${n} 人响应`,
    received: (n: number) => `收到的求助：${n} 个进行中`,
    incoming: '让别人求助',
    send: {
      nearby_need: '附近有人：需要帮助',
      nearby_now: '附近有人：快来救我',
      friend: '好友求助（没有好友会先加一位）',
      end: '结束所有收到的求助',
      request: '收到一个好友请求',
    },
    quiet: '后台没有求助',
    silent: '后台没有回答。先在电脑上运行 npm run backend。',
    source: '用哪个后台',
    sources: {
      app: ['APP 内模拟', '不联网，真机也能用'],
      computer: ['本机后台', '只在模拟器里能用。切换后从首次引导开始，解除密码是 123456'],
    } as Record<World['source'], [string, string]>,
    faults: '注入故障',
    scene: '场景',
    scenes: {
      responders: ['有人响应', '6 秒后陆续有 4 个人响应'],
      nobody: ['没有人响应', '范围每 10 秒扩大一次，最远 5 英里'],
      no_location: ['拿不到位置', '求助已建立，但没法通知附近的人'],
      offline: ['断网', '所有请求都失败'],
      reply_lost: ['超时，回复丢失', '后台收到了，前两次回复丢失'],
      unavailable: ['后台暂时不可用（503）', '求助和响应前两次失败，然后成功'],
      rate_limited: ['请求太多（429）', '求助第一次失败，3 秒后重试成功'],
      rejected: ['提交被拒绝（403）', '不能建立求助'],
      wrong_clock: ['手机时间快一天', '一切照常，位置仍然有效'],
      location_refused: ['位置不被接受', '求助能建立，但位置都被当成过期'],
      event_gone: ['查不到求助（404）', '不等于已经结束'],
      signed_out: ['登录失效（401）', '别人的位置要马上清除'],
    } as Record<Scenario, [string, string]>,
    restart: '模拟重新打开 APP',
    reset: '全部清空，回到首次引导',
    close: '关闭面板',
  },
  en: {
    title: 'Developer panel',
    note: 'Developer builds only. Release builds do not contain it.',
    truth: 'What is really happening',
    running: (n: number) => `The backend has a running call, ${n} responded`,
    received: (n: number) => `Calls received: ${n} running`,
    incoming: 'Let others call for help',
    send: {
      nearby_need: 'Someone nearby: I need help',
      nearby_now: 'Someone nearby: Help me now',
      friend: 'A friend calls (adds one if there is none)',
      end: 'End all received calls',
      request: 'Receive a friend request',
    },
    quiet: 'The backend has no running call',
    silent: 'The backend does not answer. Run npm run backend on the computer first.',
    source: 'Backend',
    sources: {
      app: ['Inside the app', 'No network. Also works on a real phone'],
      computer: ['On this computer', 'Simulator only. Switching starts over, and the PIN is 123456'],
    } as Record<World['source'], [string, string]>,
    faults: 'Injected faults',
    scene: 'Scenario',
    scenes: {
      responders: ['People respond', '4 people respond, starting after 6 seconds'],
      nobody: ['Nobody responds', 'The range grows every 10 seconds, up to 5 miles'],
      no_location: ['No location', 'The call exists, but nobody nearby can be notified'],
      offline: ['Offline', 'Every request fails'],
      reply_lost: ['Timeouts with lost replies', 'The backend gets it, the first two replies vanish'],
      unavailable: ['Temporarily unavailable (503)', 'Calls and answers fail twice, then work'],
      rate_limited: ['Too many requests (429)', 'A call fails once and works after 3 seconds'],
      rejected: ['Refused (403)', 'A call cannot be created'],
      wrong_clock: ['Phone a day ahead', 'Everything works, and positions still count'],
      location_refused: ['Positions refused', 'A call works, but every position counts as too old'],
      event_gone: ['Calls cannot be found (404)', 'Which does not mean that they ended'],
      signed_out: ['Signed out (401)', 'Positions of others have to go at once'],
    } as Record<Scenario, [string, string]>,
    restart: 'Simulate reopening the app',
    reset: 'Clear everything and start over',
    close: 'Close panel',
  },
};

export function DevPanel({
  locale,
  world,
  backend,
  onWorld,
  onSource,
  onRestart,
  onReset,
  onAlerts,
  onClose,
}: {
  locale: Locale;
  world: World;
  backend: DevBackend;
  /** The scenario changed. */
  onWorld: () => void;
  onSource: (source: World['source']) => void;
  onRestart: () => void;
  onReset: () => void;
  /** The received calls changed. */
  onAlerts: () => void;
  onClose: () => void;
}) {
  // Developers read one of these two, whatever languages the app gains.
  const t = locale === 'zh' ? text.zh : text.en;
  const [scenario, setScenario] = useState(world.scenario);
  const [truth, setTruth] = useState<Awaited<ReturnType<DevBackend['truth']>>>({
    running: false,
    responders: 0,
    alerts: 0,
  });

  const send = {
    nearby_need: () => backend.simulateAlert('need_help', false),
    nearby_now: () => backend.simulateAlert('help_now', false),
    friend: () => backend.simulateAlert('help_now', true),
    end: () => backend.endAlerts(),
    request: () => backend.simulateFriendRequest(),
  };

  useEffect(() => {
    const read = async () => setTruth(await backend.truth());
    void read();
    const timer = setInterval(() => void read(), 500);
    return () => clearInterval(timer);
  }, [backend]);

  const choose = (name: Scenario) => {
    world.scenario = name;
    setScenario(name);
    onWorld();
  };

  return (
    <Page footer={<Button label={t.close} onPress={onClose} testID="dev-close" />}>
      <Txt kind="title">{t.title}</Txt>
      <Txt kind="note">{t.note}</Txt>
      <View style={styles.truth}>
        <Txt kind="heading">{t.truth}</Txt>
        {truth ? (
          <>
            <Txt testID={truth.running ? 'truth-running' : 'truth-quiet'}>
              {truth.running ? t.running(truth.responders) : t.quiet}
            </Txt>
            <Txt testID={`truth-alerts-${truth.alerts}`}>{t.received(truth.alerts)}</Txt>
          </>
        ) : (
          <Txt testID="truth-silent">{t.silent}</Txt>
        )}
      </View>
      <Button look="quiet" label={t.restart} onPress={onRestart} testID="dev-restart" />
      <Txt kind="heading">{t.incoming}</Txt>
      {(Object.keys(t.send) as (keyof typeof t.send)[]).map((name) => (
        <Button
          key={name}
          look="quiet"
          label={t.send[name]}
          testID={`send-${name}`}
          onPress={() => {
            void send[name]().then(onAlerts, () => undefined);
            onClose();
          }}
        />
      ))}
      <Txt kind="heading">{t.scene}</Txt>
      {/* The people behind the backend on the computer always respond. */}
      {scenarios
        .filter((name) => name !== 'nobody' || world.source === 'app')
        .map((name) => (
          <Choice key={name} texts={t.scenes[name]} chosen={name === scenario} onPress={() => choose(name)} testID={`scenario-${name}`} />
        ))}
      <Txt kind="heading">{t.faults}</Txt>
      {faults.map((name) => (
        <Choice key={name} texts={t.scenes[name]} chosen={name === scenario} onPress={() => choose(name)} testID={`scenario-${name}`} />
      ))}
      <Txt kind="heading">{t.source}</Txt>
      {(['app', 'computer'] as const).map((name) => (
        <Choice
          key={name}
          texts={t.sources[name]}
          chosen={name === world.source}
          onPress={() => {
            if (name === world.source) return;
            onSource(name);
            onClose();
          }}
          testID={`source-${name}`}
        />
      ))}
      <Button look="quiet" label={t.reset} onPress={onReset} testID="dev-reset" />
    </Page>
  );
}

function Choice({
  texts: [title, note],
  chosen,
  onPress,
  testID,
}: {
  texts: [string, string];
  chosen: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen }}
      testID={testID}
      onPress={onPress}
      style={[styles.scene, chosen && styles.chosen]}
    >
      <Txt kind="heading">{title}</Txt>
      <Txt kind="note">{note}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  truth: { backgroundColor: color.panel, borderRadius: radius, padding: space.m, gap: space.s },
  scene: { borderWidth: 1.5, borderColor: color.line, borderRadius: radius, padding: space.m },
  chosen: { borderColor: color.text },
});
