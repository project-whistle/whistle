import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { HelpController } from '../core/HelpController';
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
    quiet: '后台没有求助',
    masked: '伪装状态：界面显示已关闭，求助仍在继续',
    scene: '场景',
    scenes: {
      responders: ['有人响应', '6 秒后陆续有 4 个人响应'],
      nobody: ['没有人响应', '范围每 10 秒扩大一次，最远 5 英里'],
      no_friends: ['只通知好友，但没有好友', '不会改成通知陌生人'],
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
    quiet: 'The backend has no running call',
    masked: 'Decoy state: looks closed, but the call continues',
    scene: 'Scenario',
    scenes: {
      responders: ['People respond', '4 people respond, starting after 6 seconds'],
      nobody: ['Nobody responds', 'The range grows every 10 seconds, up to 5 miles'],
      no_friends: ['Friends only, but no friends', 'It does not switch to strangers'],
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
  controller,
  onScenario,
  onRestart,
  onReset,
  onClose,
}: {
  locale: Locale;
  world: World;
  backend: MockBackend;
  controller: HelpController;
  onScenario: () => void;
  onRestart: () => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const t = text[locale];
  const [scenario, setScenario] = useState(world.scenario);
  const [truth, setTruth] = useState({ running: false, responders: 0, masked: false });

  useEffect(() => {
    const read = async () => {
      const now = await backend.truth();
      setTruth({ ...now, masked: now.running && controller.inspect().maskedEventId !== null });
    };
    void read();
    const timer = setInterval(() => void read(), 500);
    return () => clearInterval(timer);
  }, [backend, controller]);

  return (
    <Page footer={<Button label={t.close} onPress={onClose} testID="dev-close" />}>
      <Txt kind="title">{t.title}</Txt>
      <Txt kind="note">{t.note}</Txt>
      <View style={styles.truth}>
        <Txt kind="heading">{t.truth}</Txt>
        <Txt testID={truth.running ? 'truth-running' : 'truth-quiet'}>
          {truth.running ? t.running(truth.responders) : t.quiet}
        </Txt>
        {truth.masked ? <Txt testID="truth-masked">{t.masked}</Txt> : null}
      </View>
      <Button look="outline" label={t.restart} onPress={onRestart} testID="dev-restart" />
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
      <Button look="outline" label={t.reset} onPress={onReset} testID="dev-reset" />
    </Page>
  );
}

const styles = StyleSheet.create({
  truth: { backgroundColor: color.kerb, borderRadius: radius, padding: space.m, gap: space.s },
  scene: { borderWidth: 2, borderColor: color.line, borderRadius: radius, padding: space.m },
  chosen: { borderColor: color.silver },
});
