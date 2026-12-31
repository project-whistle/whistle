import { ApiError } from '../api/WhistleApi';
import { wait, type Clock } from './clock';

/** `refused` changed nothing. After `unconfirmed` nobody knows, so look again before saying more. */
export type ActionError = 'refused' | 'unconfirmed';

export const retryDelaysMs = [1_000, 2_000];

/**
 * Runs one write until its result is clear. Retries reuse the same key, so the backend does it
 * once at most. Throws the last ApiError when it stays unclear or is refused.
 */
export async function confirmed<T>(
  { clock, newId }: { clock: Clock; newId: () => string },
  write: (key: string) => Promise<T>,
): Promise<T> {
  const key = newId();
  for (let attempt = 0; ; attempt++) {
    try {
      return await write(key);
    } catch (error) {
      const delay = retryDelaysMs[attempt];
      const unclear = error instanceof ApiError && error.outcomeUnknown && error.status !== 429;
      if (!unclear || delay === undefined) throw error;
      await wait(clock, delay);
    }
  }
}

export function actionError(error: unknown): ActionError {
  if (!(error instanceof ApiError)) throw error;
  return error.outcomeUnknown ? 'unconfirmed' : 'refused';
}
