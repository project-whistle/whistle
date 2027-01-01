export interface Clock {
  /** The time of day. People and networks change it, so never measure with it. */
  now(): number;
  /** Milliseconds since some moment in the past. Changing the time of day does not touch it. */
  elapsed(): number;
  /** Returns a function that cancels the timer. */
  after(ms: number, run: () => void): () => void;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  // On iOS this goes on while the phone sleeps.
  elapsed: () => performance.now(),
  after(ms, run) {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
};

export const wait = (clock: Clock, ms: number) => new Promise<void>((done) => void clock.after(ms, done));
