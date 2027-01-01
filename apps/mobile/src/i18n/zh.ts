import type { Direction, Friend, Level, Mode } from '../domain/types';
import type { WhistleSound } from '../adapters/types';
import type { ActionError } from '../core/confirmed';
import type { FailReason, LocationIssue, PinError, Problem } from '../core/helpState';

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
  contradiction: '服务说已经有一次求助，但还查不到。',
};
const failures: Record<FailReason, { title: string; body: string }> = {
  rejected: { title: '没有发出去', body: '服务拒绝了这次求助，没有人收到通知。' },
  expired: { title: '没有发出去', body: '隔得太久，这次求助已经过期。还需要的话，请重新发出。' },
  unknown: { title: '不确定有没有发出去', body: '一直没有得到确认，请当作没有人收到。继续尝试不会变成两次求助。' },
  closed: { title: '这次求助已经关闭', body: '它发出去过，后来有人用密码关闭了。还需要的话，请重新发出。' },
  lost: { title: '查不到这次求助了', body: '不确定它是不是还在进行，请当作没有人会来。还需要的话，请重新发出。' },
};
const pinErrors: Record<PinError, string> = {
  wrong: '密码不对，再试一次',
  too_many: '试的次数太多，请等一分钟',
  unconfirmed: '没有得到确认，不确定有没有关闭。请再试一次',
  storage: '手机现在存不了密码，请再试一次',
};
/** Goes after `active.locating`. */
const locationIssues: Record<LocationIssue, string> = {
  missing: '手机暂时给不出位置，会一直重试。',
  unconfirmed: '位置还没有送到，会一直重试。',
  refused: '刚才的位置没有被接受，正在重新定位。',
};
const actionErrors: Record<ActionError, string> = {
  refused: '没有改成，请再试一次。',
  unconfirmed: '没有得到确认，不确定有没有改成。连上网后请再看一眼。',
};
const two = (n: number) => String(n).padStart(2, '0');

export const zh = {
  /** How this language is listed in the picker, in its own words. */
  languageName: '中文',
  simBanner: '模拟测试，不会真的求助',
  not911: '哨声不能代替 911。需要警察或救护车，请直接拨打 911。',
  tabs: { whistle: '哨声', community: '社区', settings: '设置' },
  common: {
    back: '返回',
    cancel: '取消',
    done: '完成',
    next: '下一步',
    save: '保存',
    delete: '删除一位',
    digits: (n: number) => `已输入 ${n} 位，共 6 位`,
    loading: '正在读取',
    noConnection: '现在连不上，看不到最新情况。',
    errors: actionErrors,
    separator: ' · ',
    date: (time: number) => {
      const d = new Date(time);
      return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
    },
    time: (time: number) => {
      const d = new Date(time);
      return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${two(d.getHours())}:${two(d.getMinutes())}`;
    },
  },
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
  failed: { ...failures, retry: '再发一次', goOn: '继续尝试', dismiss: '返回主界面' },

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
    noFriends: '你选了只通知好友，但没有确认通知到任何好友。请当作没有人会收到。',
    friendsOnly: '只通知好友',
    locationFresh: '位置已更新',
    locationStale: '位置不是最新的',
    /** Nobody can be notified without a position, so this never sounds like success. */
    locating: (issue: LocationIssue | null) =>
      `求助已建立，附近通知尚未确认，正在尝试获取位置。${issue ? locationIssues[issue] : ''}`,
    locationUnconfirmed: '最新的位置还没有确认',
    siren: '哨声不会自动响。要出声请按“吹哨”',
    recording: '录音录像：模拟中，没有真的在录',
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

  alert: {
    title: (level: Level, friend: string | null) =>
      friend ? `好友 ${friend}：${levels[level]}` : `附近有人：${levels[level]}`,
    hide: '先收起来',
    where: (direction: Direction, miles: number) =>
      miles === 0 ? '就在附近' : `${directions[direction]}，约 ${miles} 英里`,
    nowhere: '还不知道在哪里',
    arrived: '你到附近了',
    approxNote: '这是大概位置。响应后才能看到具体位置。',
    exactNote: '这是对方最新的位置。结束后会马上清除。',
    friendNote: '你们是好友，所以能直接看到具体位置。',
    noPosition: '现在收不到对方的位置。',
    checking: '正在重新确认对方的位置。',
    responded: (n: number) => (n === 0 ? '还没有人响应' : `已有 ${n} 人响应`),
    respondedNote: '人越多越安全。响应不等于已经到场。',
    youResponded: '包括你。响应不等于已经到场。',
    mightGo: '我可能会去',
    sending: '正在告诉对方',
    errors: {
      refused: '没有发出去，对方不知道你会去。',
      unconfirmed: '没有得到确认，不确定对方知不知道。请再试一次。',
    } as Record<ActionError, string>,
    navigate: '导航（模拟）',
    stopNavigation: '停止导航',
    navigating: '正在模拟走过去',
    navigatingNote: '对方只看到你的大致方向和距离。',
    stayBack: '不需要上前搏斗，在安全距离作证就好。',
    together: '最好等两三个人一起靠近',
    togetherNote: '到场、被看见，就能帮上忙。',
    friendly: '听到同样的哨声，多半是自己人',
    friendlyNote: '你吹的是“来了”，求助的人吹的是“救我”。声音能被模仿，靠近前先看清楚。',
    withNote: (note: string) => `会附上“${note}”`,
    addNote: '附上一句自我描述（选填）',
    lost: '连接断了，下面不一定是最新情况。正在重新连接。',
    over: {
      ended: { title: '求助已经结束', body: '位置已经清除。谢谢你愿意去。' },
      no_access: { title: '看不到这次求助了', body: '它可能已经结束，或者对方不再通知你。位置已经清除。' },
    },
  },
  note: {
    title: '自我描述',
    body: '响应时附上的一句话，例如“护士”“会急救”。选填，不要写姓名或电话。',
    empty: '选填，响应时附上',
    unverified: '没有人核实，别人会看到“未验证”。',
    count: (n: number, max: number) => `${n} / ${max} 个字`,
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
    prototype: '这是试用版。不会发出通知，不会读取你的位置，也不会录音或录像。只有你自己按“吹哨”时才会出声。',
    start: '开始',
  },
  signIn: {
    title: '用测试身份进入',
    body: '试用版不需要手机号，也不会建立真实账号。',
    name: '测试用户 1',
    action: '进入',
    failed: '连不上，请再试一次。',
    hasPin: '这个账号已经有解除密码',
    hasPinBody: '继续用原来的密码。以后可以在设置里修改。',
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

  notify: {
    title: '通知谁',
    whom: '我求助时，通知',
    modes: {
      A: { label: '好友', note: '只通知距离以内的好友。附近的陌生人不会收到。' },
      B: { label: '附近的人', note: '从 0.5 英里开始，响应的人不够就扩大，最远 5 英里。' },
      AB: { label: '好友和附近的人', note: '两种同时通知。' },
    } as Record<Mode, { label: string; note: string }>,
    nobody: '你还没有可以通知的好友。现在求助，没有人会收到。',
    noFriendsYet: '你还没有可以通知的好友。现在只会通知附近的人。',
    radius: '好友在多远以内才通知',
    miles: (n: number) => `${n} 英里`,
    less: '近一点',
    more: '远一点',
    silent: '静音发出',
    silentNote: '手机不响，只通知别人。担心被盯上时用。',
    receive: '接收附近的求助',
    receiveNote: '收到后再决定去不去，不去也没关系。关掉后，附近的人和好友的求助都收不到。',
  },
  friends: {
    title: '好友',
    hint: '邀请、请求和单独的通知开关',
    none: '还没有好友。',
    warning: '你求助时，好友能直接看到你的具体位置。只加你信任的人。',
    bothConfirm: '双方都确认才算好友。哨声不会读取整个通讯录。',
    wantsToAdd: '想加你为好友',
    accept: '接受',
    decline: '拒绝',
    waiting: '等对方确认',
    state: (friend: Friend): string =>
      friend.blocked
        ? '已屏蔽'
        : friend.notify_on_my_whistle
          ? friend.receive_their_whistle
            ? '互相通知'
            : '不接收对方的求助'
          : friend.receive_their_whistle
            ? '我求助时不通知对方'
            : '两边都不通知',
    notNotified: '好友现在不会收到你的求助',
    notNotifiedHint: '你选了只通知附近的人。点这里改成一起通知。',
    enterCode: '输入邀请码',
    sendRequest: '发送好友请求',
    tryCode: '模拟版可以输入 TEST-1234。',
    badCode: '这个邀请码不能用。可能输错了、过期了，或者已经用过。',
    notify_on_my_whistle: '我求助时通知对方',
    receive_their_whistle: '接收对方的求助',
    notes: {
      notify_on_my_whistle: '关掉后，对方收不到你的求助，也看不到你的位置。',
      receive_their_whistle: '关掉后，对方求助时你不会收到。',
    },
    quietly: '改开关、屏蔽或删除，对方都不会收到提示。',
    block: '屏蔽',
    blockQuestion: '再点一次，确认屏蔽',
    unblock: '取消屏蔽',
    blockedNote: '已经屏蔽。你们互相收不到求助，也看不到位置。',
    remove: '删除好友',
    removeQuestion: '再点一次，确认删除',
    gone: '你们已经不是好友了。',
  },
  addFriend: {
    title: '加好友',
    faceToFace: '面对面',
    faceToFaceNote: '对方用相机扫你的二维码',
    byCode: '邀请码',
    byCodeNote: '输入对方的，或把你的给对方',
    byPhone: '手机号',
    byPhoneNote: '输入对方的手机号',
    byContact: '手机通讯录',
    byContactNote: '从联系人里选一个',
    added: (name: string) => `${name} 已经是你的好友`,
    scanMe: '让对方扫一扫',
    scanHow: '对方打开手机自带的相机，对准二维码。要扫对方的，也是这样。',
    orTell: '不在一起？把邀请码发给对方',
    codeNote: '24 小时内有效，只能用一次。模拟版里，几秒后会有测试好友来加你。',
    another: '换一个',
    tryAgain: '再试一次',
    noCode: '没有拿到邀请码，请再试一次。',
    qrLabel: '加我为好友的二维码',
    scanned: '加这个人为好友？',
    giveMine: '把我的邀请码给对方',
    contactsTitle: '从通讯录找',
    contactsNote: '这是模拟的通讯录，人和号码都是编的。正式版会打开手机自己的联系人列表，你选谁，哨声才看到谁。',
    search: '搜索姓名或号码',
    notFound: '没有找到这个联系人。',
    onlyThisNumber: '只会用到这一个号码。',
    noPhone: '没有发出去。这个后台还不能按手机号加好友。',
    sent: '已经提交',
    sentNote: '如果对方在用哨声，会收到你的请求，接受后就是好友。为了保护别人，哨声不会告诉你对方有没有在用。',
  },
  phone: {
    title: '对方的手机号',
    incomplete: '号码不完整。请从国家区号开始写，比如 +1。',
    onlyTest: '模拟版不收真实号码。请用 +1 212 555 0101 到 0105。',
    simulated: '这是模拟，请不要输入真实号码。可以试 +1 212 555 0101。',
  },
  share: {
    title: '分享邀请',
    note: '用短信、微信等发给对方',
    notSure: '不确定对方有没有哨声？也可以把邀请发过去。',
    failed: '没有打开分享，请再试一次。',
    message: (link: string, code: string) =>
      `【哨声测试版，还不能真的用】我想在哨声上加你为好友。哨声是一个能叫附近的人来帮忙的 app。\n装好后点开：${link}\n或者输入邀请码：${code}\n24 小时内有效，只能用一次。`,
  },
  whistle: {
    title: '哨声的声音',
    hint: '先听熟，到时候才认得出',
    body: '手动打开，关掉前会一直重复。三种是同一个哨音，靠节奏区分。',
    start: '吹哨',
    stop: '关掉哨声',
    loud: '会很响，再点一次',
    listen: '试听',
    pin: { title: '输入解除密码，关掉哨声', body: '只关哨声，求助会继续。', back: '返回，继续响', closeCall: '这部手机现在核对不了密码。请返回，点“关闭求助”', unconfirmed: '现在核对不了密码，哨声还在响。连上网再试，也可以用侧边按钮调低音量' },
    sounds: {
      help_now: { name: '一直响：快来救我', note: '警告侵犯者，也让附近的人知道你需要帮助。', title: '快来救我，哨声正在响' },
      need_help: { name: '隔几秒一长声：需要帮助', note: '让附近的人知道你需要帮助。', title: '需要帮助，哨声正在响' },
      coming: { name: '隔几秒两短声：我来帮忙', note: '告诉求助的人你来了，也让其他响应者认出你。', title: '我来帮忙，哨声正在响' },
    } as Record<WhistleSound, { name: string; note: string; title: string }>,
    problems: {
      quiet: '手机音量太小，请用侧边按钮调大。',
      headphones: '哨声只在耳机里响，别人听不到。请断开耳机。',
      failed: '手机放不出哨声。请大声喊人。',
    },
    copied: '哨声能被录下来模仿。听到了也要先看清楚，再靠近。',
    loudNote: '手机设成静音也会响，声音大小跟手机音量走。',
    lockNote: '锁屏后继续响。求助的人要输解除密码才能关，来帮忙的人随时能关。',
  },
  recordings: {
    title: '录音录像（模拟）',
    hint: '查看、导出和 30 天锁定',
    simulated: '这里只演示流程。没有录下任何声音或画面，也没有真的文件。',
    none: '还没有求助过，所以没有记录。',
    name: (level: string, time: string) => `${time}，${level}`,
    upload: (done: number, all: number) => `模拟上传 ${done} / ${all} 段`,
    stillRunning: '求助还在进行，段数会继续增加。',
    uploading: '还没有传完。',
    uploadDone: '全部传完。',
    locked: (date: string) => `锁定到 ${date}，之前谁都不能删`,
    notLocked: '没有锁定，可以提前删除',
    deletedOn: (date: string) => `${date}自动删除。需要的话请在这之前导出。`,
    export: '导出（模拟）',
    exporting: '正在准备',
    exportReady: '导出流程走完了',
    exportReadyNote: '正式版会在这里给你下载文件。模拟版没有文件。',
    remove: '删除',
    removeQuestion: '再点一次，确认删除',
    cannotDelete: '还不能删。“快来救我”的录像会锁定 30 天，别人拿到你的手机也删不掉。进行中的也不能删。',
    gone: '这条记录已经删除。',
    owner: '录音录像只属于你。',
  },
  privacy: {
    title: '隐私和权限',
    hint: '现在用了什么，以后会用什么',
    trial: '这个试用版没有申请任何权限',
    trialNote: '不读取位置、通讯录、麦克风或相机，也不联网。测试数据只留在这部手机上。',
    later: '正式版打算这样做',
    points: [
      ['位置', '只在求助、响应和统计附近人数时使用。陌生人响应前只看到大概位置，结束后就看不到了。'],
      ['好友', '不读取整个通讯录，只用你选中的那一个号码。好友名单不给别人看。'],
      ['录音录像', '只在求助时录，只属于你，30 天后删除。'],
      ['通知', '用来接收附近的求助。可以随时关掉。'],
      ['法律要求', '保存在服务器上的内容，可能被法院或执法部门依法要求交出。'],
    ] as [heading: string, body: string][],
  },
  community: {
    title: '社区',
    off: '要先在“设置 > 通知谁”里打开“接收附近的求助”，才能看到附近的人数。',
    noPlace: '还不知道你的大概位置，所以看不到附近的人数。',
    nearby: (miles: number, n: number | null) =>
      n === null
        ? `附近 ${miles} 英里内，不到 5 位哨声用户开着通知`
        : `附近 ${miles} 英里内，${n} 位哨声用户开着通知`,
    nearbyNote: '开着通知，不代表一定会来。这些都是模拟的数字。',
    alerts: '正在求助的人',
    later: '尚未开放',
    followUp: '事后说明',
    places: '危险地段',
    ai: 'AI 功能',
  },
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
      unconfirmed: '没有得到确认，不确定有没有改成。请再试一次。',
      storage: '手机现在存不了密码，所以没有改。请再试一次。',
    } as Record<PinError, string>,
  },
};

export type Strings = typeof zh;
