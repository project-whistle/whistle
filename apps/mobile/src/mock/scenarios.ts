/** What the simulated world does. Chosen in the developer panel. */
export const scenarios = ['responders', 'nobody', 'no_location', 'wrong_clock'] as const;
/** Faults that are put in on purpose, in front of whichever backend is in use. */
export const faults = [
  'offline',
  'reply_lost',
  'unavailable',
  'rate_limited',
  'rejected',
  'location_refused',
  'event_gone',
  'signed_out',
] as const;

export type Fault = (typeof faults)[number];
export type Scenario = (typeof scenarios)[number] | Fault;

export type World = {
  scenario: Scenario;
  /** The backend inside the app, or the one running on this computer. */
  source: 'app' | 'computer';
};
