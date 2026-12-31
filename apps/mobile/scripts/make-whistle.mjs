// Computes the two whistles of the app. No recording is used, so anyone may reuse them.
//
//   node scripts/make-whistle.mjs
//
// Both share one voice, that of a pea whistle, and one rhythm: short, short, long. The call climbs
// and stays up, like a question. The answer comes down. 2 to 3.5 kHz is where phone speakers are
// loudest and ears most sensitive.
import { writeFileSync } from 'node:fs';

const RATE = 44_100;
const LOW = 2_300;
const MID = LOW * (4 / 3);
const HIGH = LOW * (3 / 2);
const PEA_HZ = 48;
const DEPTH = 0.45;
const JITTER = 0.5;
const BREATH = 0.1;
const DRIVE = 0.5;

/** from and to in Hz, start and length in seconds. `roll` is how strongly the pea rattles. */
const whistles = {
  whistle_call: [
    { at: 0, length: 0.18, from: LOW, to: LOW, roll: 0 },
    { at: 0.25, length: 0.18, from: MID, to: MID, roll: 0 },
    { at: 0.5, length: 0.85, from: MID, to: HIGH, roll: 1 },
  ],
  whistle_answer: [
    { at: 0, length: 0.18, from: HIGH, to: HIGH, roll: 0 },
    { at: 0.25, length: 0.18, from: MID, to: MID, roll: 0 },
    { at: 0.5, length: 0.85, from: MID, to: LOW, roll: 1 },
  ],
};
/** With the pause that belongs between two calls, so that the file can simply repeat. */
const SECONDS = 1.9;

/** Always the same "random" breath, so that the files come out identical every time. */
function noise(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 31 - 1;
  };
}
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** A real whistle is not one tone but a few close ones that fight each other. Of the note, and how loud. */
const TONES = [
  [1, 1],
  [1.037, 0.7],
  [0.918, 0.6],
];

function render(notes) {
  const out = new Float64Array(Math.round(SECONDS * RATE));
  for (const { at, length, from, to, roll } of notes) {
    const breath = noise(7);
    const phases = TONES.map(() => 0);
    const wobble = TONES.map(() => 0);
    let [low, band] = [0, 0];
    const count = Math.round(length * RATE);
    for (let i = 0; i < count; i++) {
      const t = i / RATE;
      // The glide is over after 0.18 s. Every note starts a little flat, as a blown one does.
      const blown = 1 - 0.05 * Math.exp(-t / 0.02);
      const pea = roll * smooth(t / 0.08) * Math.sin(2 * Math.PI * PEA_HZ * t);
      const hz = from * (to / from) ** smooth(t / 0.18) * blown * (1 + 0.012 * pea);
      let tone = 0;
      TONES.forEach(([ratio, level], k) => {
        // Air is never steady: each tone drifts a little on its own.
        wobble[k] += (breath() - wobble[k]) * 0.004;
        phases[k] += (2 * Math.PI * hz * ratio * (1 + JITTER * wobble[k])) / RATE;
        tone += level * Math.sin(phases[k]) + 0.03 * Math.sin(2 * phases[k]);
      });
      // Breath: noise through a narrow filter that follows the note.
      const f = 2 * Math.sin((Math.PI * hz) / RATE);
      low += f * band;
      band += f * (breath() - low - 0.35 * band);
      const loud = smooth(t / 0.02) * smooth((length - t) / 0.04) * (1 - DEPTH * roll * (0.5 + 0.5 * pea));
      out[Math.round(at * RATE) + i] += Math.tanh(DRIVE * loud * (tone + BREATH * band));
    }
  }
  const peak = out.reduce((most, x) => Math.max(most, Math.abs(x)), 0);
  return out.map((x) => (x / peak) * 0.89);
}

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((x, i) => data.writeInt16LE(Math.round(x * 32_767), i * 2));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // PCM
  head.writeUInt16LE(1, 22); // mono
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

for (const [name, notes] of Object.entries(whistles)) {
  writeFileSync(new URL(`../modules/whistle-sound/ios/${name}.wav`, import.meta.url), wav(render(notes)));
}
