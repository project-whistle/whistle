/** What the simulated world does. Chosen in the developer panel. */
export const scenarios = [
  'responders',
  'nobody',
  'no_friends',
  'no_location',
  'offline',
  'reply_lost',
  'rejected',
] as const;
export type Scenario = (typeof scenarios)[number];

export type World = { scenario: Scenario };
