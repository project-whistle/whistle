import type { Level, OwnEvent } from '../domain/types';

export type Problem = 'offline' | 'timeout' | 'unavailable' | 'busy' | 'bad_data' | 'contradiction';
/**
 * `unknown`: it may be running, and trying again repeats the same call. `closed`: it did arrive, and
 * was closed with the PIN since. `lost`: it was running, and now the backend does not know it.
 */
export type FailReason = 'rejected' | 'expired' | 'unknown' | 'closed' | 'lost';
/** `storage`: the phone cannot save anything, so nothing was changed. */
export type PinError = 'wrong' | 'too_many' | 'unconfirmed' | 'storage';

/**
 * Why the backend may not have the newest position. `missing`: the phone has none. `refused`: the
 * backend got one and did not want it.
 */
export type LocationIssue = 'missing' | 'unconfirmed' | 'refused';

export type Disarm =
  | { step: 'closed' }
  | { step: 'entering'; error: PinError | null }
  | { step: 'checking' };

export type HelpState =
  | { phase: 'idle' }
  /** `endsAt` counts like `Clock.elapsed()`. */
  | { phase: 'countdown'; level: Level; endsAt: number }
  /** With a problem set, nobody knows yet whether the request arrived. */
  | { phase: 'submitting'; level: Level; problem: Problem | null }
  | { phase: 'failed'; level: Level; reason: FailReason }
  | {
      phase: 'active';
      event: OwnEvent;
      syncedAt: number;
      connected: boolean;
      locationIssue: LocationIssue | null;
      disarm: Disarm;
    };

export type HelpAction =
  | { type: 'pressed'; level: Level; endsAt: number }
  | { type: 'cancelled' }
  | { type: 'countdown_finished' }
  | { type: 'submit_problem'; problem: Problem }
  | { type: 'submit_failed'; reason: FailReason }
  | { type: 'failure_dismissed' }
  | { type: 'submit_again' }
  | { type: 'attached'; event: OwnEvent; at: number }
  | { type: 'synced'; event: OwnEvent; at: number }
  | { type: 'sync_lost' }
  | { type: 'event_lost' }
  | { type: 'location_sent'; issue: LocationIssue | null }
  | { type: 'disarm_opened' }
  | { type: 'disarm_dismissed' }
  | { type: 'pin_submitted' }
  | { type: 'pin_refused'; error: PinError }
  | { type: 'pin_accepted' };

export const idle: HelpState = { phase: 'idle' };

/** Actions that do not fit the current phase are ignored and return the same object. */
export function reduceHelp(state: HelpState, action: HelpAction): HelpState {
  switch (action.type) {
    case 'pressed':
      return state.phase === 'idle' ? { phase: 'countdown', level: action.level, endsAt: action.endsAt } : state;
    case 'cancelled':
      return state.phase === 'countdown' ? idle : state;
    case 'countdown_finished':
      return state.phase === 'countdown' ? { phase: 'submitting', level: state.level, problem: null } : state;
    case 'submit_problem':
      return state.phase === 'submitting' ? { ...state, problem: action.problem } : state;
    case 'submit_failed':
      return state.phase === 'submitting' || state.phase === 'countdown'
        ? { phase: 'failed', level: state.level, reason: action.reason }
        : state;
    case 'failure_dismissed':
      return state.phase === 'failed' ? idle : state;
    case 'submit_again':
      return state.phase === 'failed' ? { phase: 'submitting', level: state.level, problem: null } : state;
    case 'attached':
      if (action.event.status === 'ended') {
        return state.phase === 'submitting' ? { phase: 'failed', level: state.level, reason: 'closed' } : state;
      }
      return state.phase === 'idle' ||
        state.phase === 'submitting' ||
        (state.phase === 'active' && state.event.id !== action.event.id)
        ? {
            phase: 'active',
            event: action.event,
            syncedAt: action.at,
            connected: true,
            locationIssue: null,
            disarm: { step: 'closed' },
          }
        : state;
    case 'synced': {
      if (state.phase !== 'active' || action.event.id !== state.event.id) return state;
      if (action.event.status === 'ended') return idle;
      const event = action.event.revision >= state.event.revision ? action.event : state.event;
      return { ...state, event, syncedAt: action.at, connected: true };
    }
    case 'sync_lost':
      return state.phase === 'active' && state.connected ? { ...state, connected: false } : state;
    case 'event_lost':
      return state.phase === 'active' ? { phase: 'failed', level: state.event.level, reason: 'lost' } : state;
    case 'location_sent':
      return state.phase === 'active' && state.locationIssue !== action.issue
        ? { ...state, locationIssue: action.issue }
        : state;
    case 'disarm_opened':
      return state.phase === 'active' && state.disarm.step === 'closed'
        ? { ...state, disarm: { step: 'entering', error: null } }
        : state;
    case 'disarm_dismissed':
      return state.phase === 'active' && state.disarm.step === 'entering'
        ? { ...state, disarm: { step: 'closed' } }
        : state;
    case 'pin_submitted':
      return state.phase === 'active' && state.disarm.step === 'entering'
        ? { ...state, disarm: { step: 'checking' } }
        : state;
    case 'pin_refused':
      return state.phase === 'active' && state.disarm.step === 'checking'
        ? { ...state, disarm: { step: 'entering', error: action.error } }
        : state;
    case 'pin_accepted':
      return state.phase === 'active' ? idle : state;
  }
}
