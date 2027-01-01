import type { Direction, Level } from '../domain/types';
import type { Strings } from './zh';

const directions: Record<Direction, string> = {
  N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest',
};
const levels: Record<Level, string> = { need_help: 'I need help', help_now: 'Help me now' };
const people = (n: number) => (n === 1 ? '1 person' : `${n} people`);
const miles = (n: number) => (n === 1 ? '1 mile' : `${n} miles`);
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const date = (time: number) => `${months[new Date(time).getMonth()]} ${new Date(time).getDate()}`;
const locationIssues = {
  missing: ' The phone has no position right now. It keeps trying.',
  unconfirmed: ' Your location has not got through yet. It keeps trying.',
  refused: ' The last location was not accepted, so the phone is measuring again.',
};
const problems = {
  offline: 'There is no connection right now.',
  timeout: 'It was sent, but no reply came back.',
  unavailable: 'The service is not answering right now.',
  busy: 'The service is busy and asked us to wait.',
  bad_data: 'The reply could not be read.',
  contradiction: 'The service says you already have a call, but cannot find it yet.',
};

export const en: Strings = {
  languageName: 'English',
  simBanner: 'Simulation. No real call for help.',
  not911: 'Whistle does not replace 911. If you need police or an ambulance, call 911 yourself.',
  tabs: { whistle: 'Whistle', community: 'Community', settings: 'Settings' },
  common: {
    back: 'Back',
    cancel: 'Cancel',
    done: 'Done',
    next: 'Next',
    save: 'Save',
    delete: 'Delete a digit',
    digits: (n) => `${n} of 6 digits entered`,
    loading: 'Loading',
    noConnection: 'No connection, so this may be out of date.',
    errors: {
      refused: 'That was not changed. Try again.',
      unconfirmed: 'No confirmation, so it is not clear if this changed. Check again when you are online.',
    },
    separator: ' · ',
    date,
    time: (time) => {
      const d = new Date(time);
      return `${date(time)}, ${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
    },
  },
  levels,
  levelHints: {
    need_help: 'I feel unsafe, followed or surrounded',
    help_now: 'I am being attacked, or about to be',
  },

  countdown: {
    title: (level) => `Sending “${levels[level]}”`,
    hint: 'Cancel now without a PIN',
    seconds: (n) => (n === 1 ? '1 second' : `${n} seconds`),
  },
  submitting: {
    title: 'Sending',
    waiting: 'Not confirmed yet. Do not count on anyone having received it.',
    unknownTitle: 'Not sure if it was sent',
    unknown: (problem) => `${problems[problem]} Trying again. This will not send a second call.`,
  },
  failed: {
    rejected: { title: 'Not sent', body: 'The service refused this call. Nobody was notified.' },
    expired: { title: 'Not sent', body: 'Too much time passed and this call expired. Send it again if you still need help.' },
    unknown: { title: 'Not sure if it was sent', body: 'There was no confirmation, so assume nobody received it. Trying on will not make a second call.' },
    closed: { title: 'This call was closed', body: 'It did go out, and was closed with the PIN since. Send it again if you still need help.' },
    lost: { title: 'This call cannot be found', body: 'It is not clear if it is still running, so assume nobody is coming. Send it again if you still need help.' },
    retry: 'Send again',
    goOn: 'Keep trying',
    dismiss: 'Back to main screen',
  },

  active: {
    title: (level) => `Calling for help: ${levels[level]}`,
    nobody: 'No one has responded yet',
    responded: (n) => `${people(n)} responded`,
    respondedNote: 'They might come. It does not mean they are here.',
    approach: (from, distance, n) => `${people(n)} from the ${directions[from]}, about ${miles(distance)} away`,
    accepted: 'The server accepted your call',
    notify: {
      queued: 'Notifications are waiting to go out',
      partial: 'The notification service accepted some of them',
      accepted: 'Handed to the notification service. People may not have seen them yet',
      unconfirmed: 'No notification is confirmed',
    },
    radius: (distance) => `Notification range: within ${miles(distance)}`,
    widening: 'The range keeps growing while too few people respond',
    noFriends: 'You chose friends only, but no friend is confirmed as notified. Assume no one will receive this.',
    friendsOnly: 'Friends only',
    locationFresh: 'Location is up to date',
    locationStale: 'Location is out of date',
    locating: (issue) =>
      `Your call is set up. It is not confirmed that anyone nearby was notified. Trying to get your location.${issue ? locationIssues[issue] : ''}`,
    locationUnconfirmed: 'The newest location is not confirmed',
    siren: 'The whistle does not start by itself. Tap “Whistle” to be heard',
    recording: 'Recording: simulated, nothing is recorded',
    lost: (time) => `Connection lost. This is how things were at ${time}. Reconnecting.`,
    close: 'Stop calling',
  },

  radar: {
    north: 'N',
    east: 'E',
    south: 'S',
    west: 'W',
    me: 'You',
    note: 'The radar shows rough directions and distances only.',
  },

  alert: {
    title: (level, friend) =>
      friend ? `${friend}, your friend: ${levels[level]}` : `Nearby: ${levels[level]}`,
    hide: 'Put away for now',
    where: (direction, distance) =>
      distance === 0 ? 'Very close to you' : `About ${miles(distance)} ${directions[direction]}`,
    nowhere: 'Place not known yet',
    arrived: 'You are close by',
    approxNote: 'A rough area. Respond to see the exact place.',
    exactNote: 'Where they are now. Cleared when this ends.',
    friendNote: 'You are friends, so you can see the exact place.',
    noPosition: 'Their position is not coming through right now.',
    checking: 'Checking their position again.',
    responded: (n) => (n === 0 ? 'No one has responded yet' : `${n} responded`),
    respondedNote: 'More people means more safety. Responding does not mean being there.',
    youResponded: 'Including you. Responding does not mean being there.',
    mightGo: 'I might go',
    sending: 'Letting them know',
    errors: {
      refused: 'Not sent. They do not know you might come.',
      unconfirmed: 'No confirmation, so it is not clear if they know. Try again.',
    },
    navigate: 'Directions (test)',
    stopNavigation: 'Stop directions',
    navigating: 'Simulating the walk there',
    navigatingNote: 'They only see your rough direction and distance.',
    stayBack: 'You do not need to fight. Stay at a safe distance.',
    together: 'Go closer only with others',
    togetherNote: 'Being there and being seen already helps.',
    friendly: 'The same whistle most likely means a friendly person',
    friendlyNote: 'Yours says “coming”. The one from whoever needs help says “help”. Sounds can be copied, so look before you get close.',
    withNote: (note) => `“${note}” will be included`,
    addNote: 'Say something about yourself (optional)',
    lost: 'Connection lost, so this may be out of date. Reconnecting.',
    over: {
      ended: { title: 'The call has ended', body: 'The position is cleared. Thank you for being willing to go.' },
      no_access: {
        title: 'You can no longer see this call',
        body: 'It may have ended, or you are no longer notified. The position is cleared.',
      },
    },
  },
  note: {
    title: 'About you',
    body: 'A few words sent when you respond, such as “nurse” or “know first aid”. Optional. Leave out your name and phone number.',
    empty: 'Optional, sent when you respond',
    unverified: 'Nobody checks this. Others see it as “not verified”.',
    count: (n, max) => `${n} of ${max} characters`,
  },

  pin: {
    title: 'Enter your PIN to stop',
    checking: 'Checking',
    keepGoing: 'Go back and keep calling',
    errors: {
      wrong: 'Wrong PIN. Try again',
      too_many: 'Too many tries. Wait one minute',
      unconfirmed: 'No confirmation, so it is not clear if this was closed. Try again',
      storage: 'The phone cannot save a PIN right now. Try again',
    },
  },

  welcome: {
    title: 'In danger? Call people nearby',
    points: [
      ['When to use it', 'You feel unsafe in a quiet place, or you see someone else in danger. Bystanders can whistle too.'],
      ['After you press', 'You have 3 seconds to cancel. Then people nearby who turned on alerts are asked to come.'],
      ['What helpers do', 'They show up, are seen, and act as witnesses if needed. They do not need to fight.'],
    ],
    prototype: 'This is a trial version. It sends no notifications, does not read your location, and never records. It only makes a sound when you tap “Whistle”.',
    start: 'Get started',
  },
  signIn: {
    title: 'Use a test identity',
    body: 'The trial needs no phone number and creates no real account.',
    name: 'Test user 1',
    action: 'Continue',
    failed: 'No connection. Try again.',
    hasPin: 'This account already has a PIN',
    hasPinBody: 'Keep using it. You can change it in Settings later.',
  },
  setPin: {
    title: 'Set your PIN',
    body: 'You need it to stop a call, so someone who grabs your phone cannot. Use test digits, not a PIN you really use.',
    testOnly: 'Use test digits, not a PIN you really use.',
    again: 'Enter it again',
    mismatch: 'Those did not match. Start again',
    failed: 'Not saved. Try again',
    saving: 'Saving',
  },

  notify: {
    title: 'Who gets notified',
    whom: 'When I call for help, notify',
    modes: {
      A: { label: 'Friends', note: 'Only friends within your distance. Strangers nearby will not know.' },
      B: { label: 'People nearby', note: 'Starts at 0.5 miles and grows up to 5 miles while too few people respond.' },
      AB: { label: 'Friends and people nearby', note: 'Both at the same time.' },
    },
    nobody: 'You have no friend who can be notified. If you call for help now, no one will receive it.',
    noFriendsYet: 'You have no friend who can be notified. For now, only people nearby are.',
    radius: 'Notify friends within',
    miles,
    less: 'Closer',
    more: 'Farther',
    silent: 'Call silently',
    silentNote: 'The phone makes no sound and only notifies others. For when you do not want to be noticed.',
    receive: 'Get calls for help',
    receiveNote: 'You decide each time, and it is fine not to go. When off, you get none, not even from friends.',
  },
  friends: {
    title: 'Friends',
    hint: 'Invites, requests and alerts for each friend',
    none: 'No friends yet.',
    warning: 'When you call for help, friends see exactly where you are. Only add people you trust.',
    bothConfirm: 'You both have to confirm. Whistle never reads your whole address book.',
    wantsToAdd: 'Wants to be your friend',
    accept: 'Accept',
    decline: 'Decline',
    waiting: 'Waiting for them to confirm',
    state: (friend) =>
      friend.blocked
        ? 'Blocked'
        : friend.notify_on_my_whistle
          ? friend.receive_their_whistle
            ? 'You notify each other'
            : 'You do not get their calls'
          : friend.receive_their_whistle
            ? 'They do not get your calls'
            : 'No alerts either way',
    notNotified: 'Friends do not get your calls right now',
    notNotifiedHint: 'You chose people nearby only. Tap to notify both.',
    enterCode: 'Enter a code',
    sendRequest: 'Send friend request',
    tryCode: 'In this simulation, try TEST-1234.',
    badCode: 'This code does not work. It may be mistyped, expired or already used.',
    notify_on_my_whistle: 'Notify them when I call',
    receive_their_whistle: 'Get their calls',
    notes: {
      notify_on_my_whistle: 'When off, they do not get your calls and cannot see where you are.',
      receive_their_whistle: 'When off, you do not know when they call for help.',
    },
    quietly: 'They are not told when you change this, block or remove them.',
    block: 'Block',
    blockQuestion: 'Tap again to block',
    unblock: 'Unblock',
    blockedNote: 'Blocked. Neither of you gets the other’s calls or position.',
    remove: 'Remove friend',
    removeQuestion: 'Tap again to remove',
    gone: 'You are no longer friends.',
  },
  addFriend: {
    title: 'Add a friend',
    faceToFace: 'Face to face',
    faceToFaceNote: 'They scan your QR code',
    byCode: 'Invite code',
    byCodeNote: 'Enter theirs or give yours',
    byPhone: 'Phone number',
    byPhoneNote: 'Type in their number',
    byContact: 'Phone contacts',
    byContactNote: 'Pick one of your contacts',
    added: (name) => `${name} is now your friend`,
    scanMe: 'Let them scan this',
    scanHow: 'They open their phone’s own camera and point it at the code. You scan theirs the same way.',
    orTell: 'Not in the same place? Send them the code',
    codeNote: 'Works once, for 24 hours. In this simulation a test friend uses it after a few seconds.',
    another: 'New code',
    tryAgain: 'Try again',
    noCode: 'Could not get a code. Please try again.',
    qrLabel: 'QR code to add me as a friend',
    scanned: 'Add this person?',
    giveMine: 'Give them my code instead',
    contactsTitle: 'Find in contacts',
    contactsNote: 'These contacts are simulated, with invented people and numbers. The real app opens your phone’s own contact list and only sees the person you pick.',
    search: 'Search name or number',
    notFound: 'No contact found.',
    onlyThisNumber: 'Only this one number is used.',
    noPhone: 'Not sent. This backend cannot add friends by phone number yet.',
    sent: 'Submitted',
    sentNote: 'If they use Whistle, they get your request and become your friend once they accept. To protect others, Whistle never tells you whether someone uses it.',
  },
  phone: {
    title: 'Their phone number',
    incomplete: 'This number is not complete. Start with the country code, like +1.',
    onlyTest: 'The simulation takes no real numbers. Use +1 212 555 0101 to 0105.',
    simulated: 'This is a simulation, so please do not enter a real number. Try +1 212 555 0101.',
  },
  share: {
    title: 'Share an invite',
    note: 'By text message or any chat app',
    notSure: 'Not sure they have Whistle? Send them an invite too.',
    failed: 'Could not open sharing. Please try again.',
    message: (link, code) =>
      `[Whistle test version, not for real use yet] I would like to add you as a friend on Whistle, an app that calls people nearby for help.\nInstall it, then open: ${link}\nOr enter this invite code: ${code}\nIt works once, for 24 hours.`,
  },
  whistle: {
    title: 'Whistle sounds',
    hint: 'Learn it now to recognise it later',
    body: 'You turn it on, and it sounds until you turn it off. All three are the same whistle. The rhythm tells them apart.',
    start: 'Whistle',
    stop: 'Whistle off',
    loud: 'It is loud. Tap again',
    listen: 'Listen',
    pin: { title: 'Enter your PIN to stop the whistle', body: 'Only the whistle stops. The call for help goes on.', back: 'Go back, keep whistling', closeCall: 'This phone cannot check your PIN right now. Go back and tap “Stop calling”', unconfirmed: 'The PIN cannot be checked right now, so the whistle is still on. Try again when you are online, or turn it down with the side buttons' },
    sounds: {
      help_now: { name: 'Without a pause: help me now', note: 'Warns the attacker, and tells people nearby that you need help.', title: 'Help me now: whistle is on' },
      need_help: { name: 'One long blow every few seconds: I need help', note: 'Tells people nearby that you need help.', title: 'I need help: whistle is on' },
      coming: { name: 'Two short blows every few seconds: I am coming', note: 'Tells the person who called that you are on the way, and shows other helpers who you are.', title: 'I am coming: whistle is on' },
    },
    problems: {
      quiet: 'The phone is turned down. Use the side buttons to make it louder.',
      headphones: 'Only your headphones play it, so nobody else hears it. Disconnect them.',
      failed: 'The phone cannot play the whistle. Shout for help.',
    },
    copied: 'A whistle can be recorded and copied. Look before you get close.',
    loudNote: 'It sounds even in silent mode, as loud as your phone’s volume.',
    lockNote: 'It goes on while the phone is locked. Whoever calls for help needs their PIN to stop it. Helpers can stop it any time.',
  },
  recordings: {
    title: 'Recordings (simulated)',
    hint: 'View, export and the 30-day lock',
    simulated: 'This only shows the steps. No sound or picture was recorded, and there is no file.',
    none: 'You have not called for help yet, so there is nothing here.',
    name: (level, time) => `${time}, ${level}`,
    upload: (done, all) => `Simulated upload: ${done} of ${all} parts`,
    stillRunning: 'The call is still running, so there will be more parts.',
    uploading: 'Not finished yet.',
    uploadDone: 'All parts are uploaded.',
    locked: (day) => `Locked until ${day}. Nobody can delete it before that`,
    notLocked: 'Not locked. You can delete it early',
    deletedOn: (day) => `Deleted automatically on ${day}. Export it before then if you need it.`,
    export: 'Export (simulated)',
    exporting: 'Preparing',
    exportReady: 'Those were all the steps',
    exportReadyNote: 'The real app will offer the file here. The simulation has none.',
    remove: 'Delete',
    removeQuestion: 'Tap again to delete',
    cannotDelete:
      'This cannot be deleted yet. “Help me now” recordings are locked for 30 days, even if someone takes your phone. A running call cannot be deleted either.',
    gone: 'This recording was deleted.',
    owner: 'Recordings belong to you only.',
  },
  privacy: {
    title: 'Privacy and permissions',
    hint: 'What is used now, and what will be',
    trial: 'This trial asks for no permissions',
    trialNote: 'It reads no location, contacts, microphone or camera and does not go online. Test data stays on this phone.',
    later: 'Plans for the real app',
    points: [
      ['Location', 'Used only when you call, respond or count people nearby. Strangers see a rough area until they respond, and nothing once it ends.'],
      ['Friends', 'We never read your whole address book, only the one number you pick. Nobody else sees your list of friends.'],
      ['Recordings', 'Made only during a call. They belong to you and are deleted after 30 days.'],
      ['Notifications', 'For calls for help nearby. You can turn them off at any time.'],
      ['Legal requests', 'A court or the police may legally demand what is stored on the server.'],
    ],
  },
  community: {
    title: 'Community',
    off: 'Turn on “Get calls for help” in Settings > Who gets notified to see how many people are nearby.',
    noPlace: 'Your rough area is not known yet, so the number of people nearby is not either.',
    nearby: (distance, n) =>
      n === null
        ? `Fewer than 5 Whistle users have alerts on within ${miles(distance)}`
        : `${n} Whistle users have alerts on within ${miles(distance)}`,
    nearbyNote: 'Having alerts on does not mean they will come. These numbers are simulated.',
    alerts: 'Calling for help now',
    later: 'Not open yet',
    followUp: 'Follow-ups',
    places: 'Risky places',
    ai: 'AI features',
  },
  settings: {
    title: 'Settings',
    language: 'Language',
    pin: 'PIN',
    pinHint: 'Change the PIN that stops a call for help',
    about: 'About',
    aboutBody: 'Whistle is a free, open-source mutual-aid safety app. This is trial version 0.1.',
  },
  changePin: {
    current: 'Enter your current PIN',
    next: 'Enter your new PIN',
    saved: 'PIN updated',
    failed: 'Not updated',
    reasons: {
      wrong: 'Your current PIN was wrong.',
      too_many: 'Too many tries. Wait one minute and try again.',
      unconfirmed: 'No confirmation, so it is not clear if it changed. Try again.',
      storage: 'The phone cannot save a PIN right now, so nothing changed. Try again.',
    },
  },
};
