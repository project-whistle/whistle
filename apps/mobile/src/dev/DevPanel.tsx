import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Locale } from '../i18n';
import type { MockBackend } from '../mock/MockBackend';
import { scenarios, type Scenario, type World } from '../mock/scenarios';
import { Button, Page, Txt } from '../ui/parts';
import { color, radius, space } from '../ui/theme';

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
    scene: '场景',
    scenes: {
      responders: ['有人响应', '6 秒后陆续有 4 个人响应'],
      nobody: ['没有人响应', '范围每 10 秒扩大一次，最远 5 英里'],
      no_location: ['拿不到位置', '求助已建立，但没法通知附近的人'],
      offline: ['断网（注入故障）', '所有请求都失败'],
      reply_lost: ['回复丢失（注入故障）', '后台收到了，前两次回复丢失'],
      rejected: ['提交被拒绝（注入故障）', '后台拒绝建立求助'],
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
    scene: 'Scenario',
    scenes: {
      responders: ['People respond', '4 people respond, starting after 6 seconds'],
      nobody: ['Nobody responds', 'The range grows every 10 seconds, up to 5 miles'],
      no_location: ['No location', 'The call exists, but nobody nearby can be notified'],
      offline: ['Offline (injected fault)', 'Every request fails'],
      reply_lost: ['Lost replies (injected fault)', 'The backend gets it, the first two replies vanish'],
      rejected: ['Refused (injected fault)', 'The backend refuses the call'],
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
  onScenario,
  onRestart,
  onReset,
  onAlerts,
  onClose,
}: {
  locale: Locale;
  world: World;
  backend: MockBackend;
  onScenario: () => void;
  onRestart: () => void;
  onReset: () => void;
  /** The received calls changed. */
  onAlerts: () => void;
  onClose: () => void;
}) {
  // Developers read one of these two, whatever languages the app gains.
  const t = locale === 'zh' ? text.zh : text.en;
  const [scenario, setScenario] = useState(world.scenario);
  const [truth, setTruth] = useState({ running: false, responders: 0, alerts: 0 });

  const send = {
    nearby_need: () => backend.simulateAlert('need_help', false),
    nearby_now: () => backend.simulateAlert('help_now', false),
    friend: () => backend.simulateAlert('help_now', true),
    end: async () => backend.endAlerts(),
    request: () => backend.simulateFriendRequest(),
  };

  useEffect(() => {
    const read = async () => setTruth(await backend.truth());
    void read();
    const timer = setInterval(() => void read(), 500);
    return () => clearInterval(timer);
  }, [backend]);

  return (
    <Page footer={<Button label={t.close} onPress={onClose} testID="dev-close" />}>
      <Txt kind="title">{t.title}</Txt>
      <Txt kind="note">{t.note}</Txt>
      <View style={styles.truth}>
        <Txt kind="heading">{t.truth}</Txt>
        <Txt testID={truth.running ? 'truth-running' : 'truth-quiet'}>
          {truth.running ? t.running(truth.responders) : t.quiet}
        </Txt>
        <Txt testID={`truth-alerts-${truth.alerts}`}>{t.received(truth.alerts)}</Txt>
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
            void send[name]().then(onAlerts);
            onClose();
          }}
        />
      ))}
      <Txt kind="heading">{t.scene}</Txt>
      {scenarios.map((name) => (
        <Pressable
          key={name}
          accessibilityRole="radio"
          accessibilityState={{ checked: name === scenario }}
          testID={`scenario-${name}`}
          onPress={() => {
            world.scenario = name;
            setScenario(name);
            onScenario();
          }}
          style={[styles.scene, name === scenario && styles.chosen]}
        >
          <Txt kind="heading">{t.scenes[name][0]}</Txt>
          <Txt kind="note">{t.scenes[name][1]}</Txt>
        </Pressable>
      ))}
      <Button look="quiet" label={t.reset} onPress={onReset} testID="dev-reset" />
    </Page>
  );
}

const styles = StyleSheet.create({
  truth: { backgroundColor: color.panel, borderRadius: radius, padding: space.m, gap: space.s },
  scene: { borderWidth: 1.5, borderColor: color.line, borderRadius: radius, padding: space.m },
  chosen: { borderColor: color.text },
});
