import { ApiError, type WhistleApi } from '../api/WhistleApi';
import type { LocationSample } from '../domain/types';
import type { LocationIssue } from './helpState';
import type { LocationSampler } from './LocationSampler';

type Update = { readonly key: string; readonly seq: number; readonly sample: LocationSample };
type Deps = { api: WhistleApi; sampler: LocationSampler; newId: () => string };

/**
 * Sends the positions of one call for help. The backend takes only the number after the last one
 * it accepted, and it alone knows that number: there may be another phone, or the app was
 * restarted. Nothing about it is saved on the phone.
 */
export class LocationSender {
  /** The last number that the backend accepted. null when it has to be asked. */
  private accepted: number | null = null;
  /** May or may not have arrived. Repeated exactly as it was before anything new is sent. */
  private unclear: Update | null = null;
  private busy: Promise<LocationIssue | null> | null = null;

  constructor(
    private readonly deps: Deps,
    readonly eventId: string,
  ) {}

  /** null when the backend has accepted a new position, or when it is not `wanted` any more. */
  send(wanted: () => boolean): Promise<LocationIssue | null> {
    this.busy ??= this.round(wanted).finally(() => (this.busy = null));
    return this.busy;
  }

  private async round(wanted: () => boolean): Promise<LocationIssue | null> {
    const { sampler, newId } = this.deps;
    if (this.unclear && (await this.put(this.unclear)) === 'unconfirmed') return 'unconfirmed';
    // Refused once may mean that another phone was faster. Then everything is asked and measured anew.
    for (const again of [false, true]) {
      if (!wanted()) return null;
      const [accepted, sample] = await Promise.all([this.accepted ?? this.ask(), sampler.sample(again)]);
      if (!wanted()) return null;
      if (typeof sample === 'string') return sample;
      if (accepted === null) return 'unconfirmed';
      const issue = await this.put({ key: newId(), seq: accepted + 1, sample });
      if (issue !== 'refused') return issue;
    }
    return 'refused';
  }

  private async put(update: Update): Promise<LocationIssue | null> {
    try {
      const state = await this.deps.api.updateLocation(this.eventId, update.seq, update.sample, update.key);
      this.unclear = null;
      this.accepted = state.accepted_seq;
      return null;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.unclear = error.outcomeUnknown ? update : null;
      this.accepted = null;
      return error.outcomeUnknown ? 'unconfirmed' : 'refused';
    }
  }

  private async ask(): Promise<number | null> {
    try {
      return (this.accepted = (await this.deps.api.getLocationState(this.eventId)).accepted_seq);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      return null;
    }
  }
}
