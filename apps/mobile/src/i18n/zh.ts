import type { Direction, Level } from '../domain/types';
import type { FailReason, PinError, Problem } from '../core/helpState';

const directions: Record<Direction, string> = {
  N: '北边', NE: '东北边', E: '东边', SE: '东南边', S: '南边', SW: '西南边', W: '西边', NW: '西北边',
};
const levels: Record<Level, string> = { need_help: '需要帮助', help_now: '快来救我' };
const levelHints: Record<Level, string> = {
  need_help: '感觉不安全，被跟踪或被围住',
  help_now: '正在被攻击，或马上会被攻击',
};
const problems: Record<Problem, string> = {
  offline: '现在连不上网络。',
  timeout: '发出去了，但没有收到回复。',
  unavailable: '服务暂时没有回应。',
  busy: '服务正忙，要等一会儿。',
  bad_data: '收到的回复看不懂。',
};
const failures: Record<FailReason, { title: string; body: string }> = {
  rejected: { title: '没有发出去', body: '服务拒绝了这次求助，没有人收到通知。' },
  expired: { title: '没有发出去', body: '隔得太久，这次求助已经过期。还需要的话，请重新发出。' },
  unknown: { title: '不确定有没有发出去', body: '试了两分钟，一直没有得到确认。请当作没有人收到。' },
};
const pinErrors: Record<PinError, string> = {
  wrong: '密码不对，再试一次',
  too_many: '试的次数太多，请等一分钟',
  unconfirmed: '没有连上，还没关闭。请再试一次',
};

export const zh = {
  /** How this language is listed in the picker, in its own words. */
  languageName: '中文',
  simBanner: '模拟测试，不会真的求助',
  not911: '哨声不能代替 911。需要警察或救护车，请直接拨打 911。',
  tabs: { whistle: '哨声', community: '社区', settings: '设置' },
  common: { next: '下一步', back: '返回', cancel: '取消', delete: '删除一位', digits: (n: number) => `已输入 ${n} 位，共 6 位` },
  levels,
  levelHints,

  countdown: {
    title: (level: Level) => `“${levels[level]}”马上发出`,
    hint: '现在取消，不需要密码',
    seconds: (n: number) => `${n} 秒`,
  },
  submitting: {
    title: '正在提交',
    waiting: '还没有确认，先不要当作已经有人收到。',
    unknownTitle: '还不知道有没有发出去',
    unknown: (problem: Problem) => `${problems[problem]}正在自动重试，不会重复求助。`,
  },
  failed: { ...failures, retry: '再发一次', dismiss: '返回主界面' },

  active: {
    title: (level: Level) => `求助进行中：${levels[level]}`,
    nobody: '还没有人响应',
    responded: (n: number) => `${n} 人响应`,
    respondedNote: '响应表示可能会来，不等于已经到场。',
    approach: (from: Direction, miles: number, n: number) => `${n} 人从${directions[from]}过来，约 ${miles} 英里`,
    accepted: '服务器已接受求助',
    notify: {
      queued: '通知正在排队',
      partial: '通知服务接受了一部分',
      accepted: '通知服务已接受，对方不一定已经看到',
      unconfirmed: '没有确认发出任何通知',
    },
    radius: (miles: number) => `通知范围：${miles} 英里内`,
    widening: '响应的人不够时，会继续扩大',
    noFriends: '你选了只通知好友，但没有可以通知的好友，所以没有人会收到。',
    locationFresh: '位置已更新',
    locationStale: '位置不是最新的',
    locationMissing: '拿不到位置，暂时没法通知附近的人。',
    siren: '哨声：模拟中，不会出声',
    lost: (time: string) => `连接断了。下面是 ${time} 的情况，正在重新连接。`,
    close: '关闭求助',
  },

  radar: {
    north: '北',
    east: '东',
    south: '南',
    west: '西',
    me: '我',
    note: '雷达图只表示大致方向和距离。',
  },

  pin: {
    title: '输入解除密码',
    checking: '正在确认',
    keepGoing: '返回，继续求助',
    errors: pinErrors,
  },

  welcome: {
    title: '遇到危险，叫附近的人来',
    points: [
      ['什么时候用', '在人少的地方感到不安全，或者看到别人有危险。旁观者也可以吹哨。'],
      ['按下之后', '3 秒内可以取消。之后会通知附近开着通知的人，请他们过来。'],
      ['来的人做什么', '到场、被看见、必要时作证。不需要上前搏斗。'],
    ] as [heading: string, body: string][],
    prototype: '这是试用版。不会发出通知，不会读取你的位置，也不会录音、录像或出声。',
    start: '开始',
  },
  signIn: {
    title: '用测试身份进入',
    body: '试用版不需要手机号，也不会建立真实账号。',
    name: '测试用户 1',
    action: '进入',
  },
  setPin: {
    title: '设置解除密码',
    body: '关闭求助时要输入它，别人抢走手机也关不掉。请用测试数字，不要用你的常用密码。',
    testOnly: '请用测试数字，不要用你的常用密码。',
    again: '再输入一次',
    mismatch: '两次输入不一样，请重新设置',
    failed: '没有保存成功，请再试一次',
    saving: '正在保存',
  },

  community: { title: '社区', body: '附近开着通知的人数、事后说明和参考资料会放在这里。这一版还没有做。' },
  settings: {
    title: '设置',
    language: '语言',
    pin: '解除密码',
    pinHint: '修改关闭求助时用的密码',
    about: '关于',
    aboutBody: '哨声是免费、开源的互助安全 APP。这是试用版 0.1。',
  },
  changePin: {
    current: '输入现在的解除密码',
    next: '输入新的解除密码',
    saved: '密码已更新',
    failed: '没有更新',
    reasons: {
      wrong: '现在的解除密码不对。',
      too_many: '试的次数太多，请等一分钟再试。',
      unconfirmed: '没有连上，请再试一次。',
    } as Record<PinError, string>,
    done: '完成',
  },
};

export type Strings = typeof zh;
