import type { KeyValueStore, Recording, RecordingsAdapter } from '../adapters/types';
import type { Clock } from '../core/clock';
import type { MockBackend, PastCall } from './MockBackend';

const KEY = 'mock_recordings';
const DAY = 24 * 3600_000;
const KEPT_DAYS = 30;
const PART_MS = 10_000;
const MAX_PARTS = 18;
const EXPORT_MS = 2_500;

type Saved = { removed: string[]; exports: Record<string, number> };

/** Plays through the recording steps. Nothing is recorded, and there is no file behind any of it. */
export class MockRecordings implements RecordingsAdapter {
  constructor(
    private readonly clock: Clock,
    private readonly store: KeyValueStore,
    private readonly backend: MockBackend,
  ) {}

  async list(): Promise<Recording[]> {
    const [calls, saved] = await Promise.all([this.backend.calls(), this.load()]);
    return calls
      .map((call) => this.describe(call, saved))
      .filter((recording) => !saved.removed.includes(recording.id) && recording.deleted_on > this.clock.now());
  }

  async export(id: string): Promise<void> {
    const saved = await this.load();
    saved.exports[id] = this.clock.now();
    await this.store.set(KEY, JSON.stringify(saved));
  }

  async remove(id: string): Promise<boolean> {
    const recording = (await this.list()).find((other) => other.id === id);
    if (!recording || recording.ended_at === null) return false;
    if (recording.locked_until !== null && recording.locked_until > this.clock.now()) return false;
    const saved = await this.load();
    saved.removed.push(id);
    await this.store.set(KEY, JSON.stringify(saved));
    return true;
  }

  reset = () => this.store.remove(KEY);

  private describe({ id, level, startedAt, endedAt }: PastCall, { exports }: Saved): Recording {
    const now = this.clock.now();
    const total = Math.min(MAX_PARTS, Math.ceil(((endedAt ?? now) - startedAt) / PART_MS) || 1);
    // Every part arrives a few seconds after it was "recorded".
    const uploaded = Math.min(total, Math.floor((now - startedAt) / (PART_MS + 4_000)));
    const kept = (endedAt ?? now) + KEPT_DAYS * DAY;
    const exportedAt = exports[id];
    return {
      id,
      level,
      started_at: startedAt,
      ended_at: endedAt,
      parts: { uploaded, total },
      locked_until: level === 'help_now' ? kept : null,
      deleted_on: kept,
      export: exportedAt === undefined ? 'none' : now - exportedAt < EXPORT_MS ? 'preparing' : 'ready',
    };
  }

  private async load(): Promise<Saved> {
    const saved = await this.store.get(KEY);
    return saved ? (JSON.parse(saved) as Saved) : { removed: [], exports: {} };
  }
}
