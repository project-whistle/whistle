import type { KeyValueStore, Recording, RecordingsAdapter } from '../adapters/types';
import type { Clock } from '../core/clock';
import type { Level, OwnEvent } from '../domain/types';

const KEY = 'mock_recordings';
const DAY = 24 * 3600_000;
const KEPT_DAYS = 30;
const PART_MS = 10_000;
const MAX_PARTS = 18;
const EXPORT_MS = 2_500;

type Call = { id: string; level: Level; startedAt: number; endedAt: number | null; exportedAt: number | null };

/** Plays through the recording steps. Nothing is recorded, and there is no file behind any of it. */
export class MockRecordings implements RecordingsAdapter {
  private calls: Promise<Call[]> | null = null;

  constructor(
    private readonly clock: Clock,
    private readonly store: KeyValueStore,
  ) {}

  /** Pretends to record while the person's own call is running. */
  async follow(running: OwnEvent | null): Promise<void> {
    const calls = await this.load();
    let changed = false;
    for (const call of calls) {
      if (call.endedAt === null && call.id !== running?.id) {
        call.endedAt = this.clock.now();
        changed = true;
      }
    }
    if (running) {
      const known = calls.find((call) => call.id === running.id);
      if (!known) {
        const startedAt = Date.parse(running.started_at);
        calls.unshift({ id: running.id, level: running.level, startedAt, endedAt: null, exportedAt: null });
        changed = true;
      } else if (known.endedAt !== null) {
        // The app was closed in between, but the call went on.
        known.endedAt = null;
        changed = true;
      }
    }
    if (changed) await this.save(calls);
  }

  async list(): Promise<Recording[]> {
    const now = this.clock.now();
    return (await this.load()).map((call) => this.describe(call)).filter(({ deleted_on }) => deleted_on > now);
  }

  async export(id: string): Promise<void> {
    const calls = await this.load();
    const call = calls.find((other) => other.id === id);
    if (!call) return;
    call.exportedAt = this.clock.now();
    await this.save(calls);
  }

  async remove(id: string): Promise<boolean> {
    const calls = await this.load();
    const index = calls.findIndex((call) => call.id === id);
    const call = calls[index];
    if (!call || call.endedAt === null) return false;
    const { locked_until } = this.describe(call);
    if (locked_until !== null && locked_until > this.clock.now()) return false;
    calls.splice(index, 1);
    await this.save(calls);
    return true;
  }

  async reset(): Promise<void> {
    this.calls = null;
    await this.store.remove(KEY);
  }

  private describe({ id, level, startedAt, endedAt, exportedAt }: Call): Recording {
    const now = this.clock.now();
    const total = Math.min(MAX_PARTS, Math.ceil(((endedAt ?? now) - startedAt) / PART_MS) || 1);
    // Every part arrives a few seconds after it was "recorded".
    const uploaded = Math.max(0, Math.min(total, Math.floor((now - startedAt) / (PART_MS + 4_000))));
    const kept = (endedAt ?? now) + KEPT_DAYS * DAY;
    return {
      id,
      level,
      started_at: startedAt,
      ended_at: endedAt,
      parts: { uploaded, total },
      locked_until: level === 'help_now' ? kept : null,
      deleted_on: kept,
      export: exportedAt === null ? 'none' : now - exportedAt < EXPORT_MS ? 'preparing' : 'ready',
    };
  }

  private load(): Promise<Call[]> {
    this.calls ??= this.store.get(KEY).then((saved) => (saved ? (JSON.parse(saved) as Call[]) : []));
    return this.calls;
  }

  private save = (calls: Call[]) => this.store.set(KEY, JSON.stringify(calls));
}
