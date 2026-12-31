import type { Direction, Level } from '../domain/types';
import type { Strings } from './zh';

const directions: Record<Direction, string> = {
  N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest',
};
const levels: Record<Level, string> = { need_help: 'I need help', help_now: 'Help me now' };
const people = (n: number) => (n === 1 ? '1 person' : `${n} people`);
const miles = (n: number) => (n === 1 ? '1 mile' : `${n} miles`);
const problems = {
  offline: 'There is no connection right now.',
  timeout: 'It was sent, but no reply came back.',
  unavailable: 'The service is not answering right now.',
  busy: 'The service is busy and asked us to wait.',
  bad_data: 'The reply could not be read.',
};

export const en: Strings = {
  languageName: 'English',
  simBanner: 'Simulation. No real call for help.',
  not911: 'Whistle does not replace 911. If you need police or an ambulance, call 911 yourself.',
  tabs: { whistle: 'Whistle', community: 'Community', settings: 'Settings' },
  common: { next: 'Next', back: 'Back', cancel: 'Cancel', delete: 'Delete a digit', digits: (n) => `${n} of 6 digits entered` },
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
    unknown: { title: 'Not sure if it was sent', body: 'Two minutes passed without a confirmation. Assume nobody received it.' },
    retry: 'Send again',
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
    noFriends: 'You chose friends only, but there is no friend to notify. No one will receive this.',
    locationFresh: 'Location is up to date',
    locationStale: 'Location is out of date',
    locationMissing: 'Your location is not available, so people nearby cannot be notified yet.',
    siren: 'Whistle sound: simulated, silent',
    lost: (time) => `Connection lost. This is how things were at ${time}. Reconnecting.`,
    close: 'Stop calling for help',
  },

  radar: {
    north: 'N',
    east: 'E',
    south: 'S',
    west: 'W',
    me: 'You',
    note: 'The radar shows rough directions and distances only.',
  },

  pin: {
    title: 'Enter your PIN to stop',
    checking: 'Checking',
    keepGoing: 'Go back and keep calling',
    errors: {
      wrong: 'Wrong PIN. Try again',
      too_many: 'Too many tries. Wait one minute',
      unconfirmed: 'No connection, so this is still on. Try again',
    },
  },

  welcome: {
    title: 'In danger? Call people nearby',
    points: [
      ['When to use it', 'You feel unsafe in a quiet place, or you see someone else in danger. Bystanders can whistle too.'],
      ['After you press', 'You have 3 seconds to cancel. Then people nearby who turned on alerts are asked to come.'],
      ['What helpers do', 'They show up, are seen, and act as witnesses if needed. They do not need to fight.'],
    ],
    prototype: 'This is a trial version. It sends no notifications, does not read your location, and never records or makes a sound.',
    start: 'Get started',
  },
  signIn: {
    title: 'Use a test identity',
    body: 'The trial needs no phone number and creates no real account.',
    name: 'Test user 1',
    action: 'Continue',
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

  community: { title: 'Community', body: 'How many people nearby have alerts on, follow-ups and guides will live here. Not in this version yet.' },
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
      unconfirmed: 'No connection. Try again.',
    },
    done: 'Done',
  },
};
