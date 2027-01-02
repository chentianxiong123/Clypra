import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const [file, seconds = '7', frequency = '440', reference, expectedGain] = process.argv.slice(2);
if (!file) throw new Error('Usage: node scripts/regression/check-test-tone.mjs FILE [SECONDS FREQUENCY_OR_HZ@SECONDS,... [REFERENCE EXPECTED_GAIN]]');
const duration = Number(seconds);
assert(Number.isFinite(duration) && duration >= 1 && duration <= 120, 'Duration must be 1-120 seconds');
let cursor = 0;
const segments = frequency.split(',').map((part) => {
  const fields = part.split('@');
  assert(fields.length <= 2 && fields.every((field) => field.trim() !== ''), 'Invalid tone segment');
  const hz = Number(fields[0]);
  const length = fields.length === 2 ? Number(fields[1]) : duration;
  assert(Number.isFinite(hz) && hz >= 20 && hz <= 10000, 'Frequency must be 20-10000 Hz');
  assert(Number.isFinite(length) && length >= 1, 'Tone segments must be at least 1 second');
  const segment = { start: cursor, end: cursor + length, hz };
  cursor += length;
  return segment;
});
assert(Math.abs(cursor - duration) < 0.001, 'Tone segment durations must match total duration');

function decode(source) {
  const decoded = spawnSync('ffmpeg', [
    '-v', 'error', '-i', source, '-map', '0:a:0', '-t', String(duration + 0.25),
    '-ac', '1', '-ar', '48000', '-f', 'f32le', 'pipe:1',
  ], { timeout: 60000, maxBuffer: 32 * 1024 * 1024 });
  if (decoded.error) throw decoded.error;
  assert.equal(decoded.status, 0, String(decoded.stderr));
  const pcm = decoded.stdout;
  assert.equal(pcm.length % 4, 0, 'Incomplete PCM sample');
  const frames = pcm.length / 4;
  assert(Math.abs(frames / 48000 - duration) <= 0.05, 'Unexpected decoded audio duration');
  return pcm;
}
const pcm = decode(file);
const referencePcm = reference ? decode(reference) : null;
const gain = Number(expectedGain);
if (reference) assert(Number.isFinite(gain) && gain > 0, 'Expected gain must be positive');

// This validator is for sine fixtures, not speech or music. Skip windows crossing a tone boundary.
const windows = [];
for (let start = 0.25; start + 0.5 <= duration - 0.1; start += 0.5) {
  const segment = segments.find((item) => start >= item.start && start + 0.5 <= item.end);
  if (!segment) continue;
  const hz = segment.hz;
  let power = 0;
  let referencePower = 0;
  let crossings = 0;
  let previous = pcm.readFloatLE(Math.floor(start * 48000) * 4);
  for (let i = 0; i < 24000; i++) {
    const value = pcm.readFloatLE((Math.floor(start * 48000) + i) * 4);
    assert(Number.isFinite(value), 'Nonfinite PCM sample');
    power += value * value;
    if (referencePcm) {
      const referenceValue = referencePcm.readFloatLE((Math.floor(start * 48000) + i) * 4);
      assert(Number.isFinite(referenceValue), 'Nonfinite reference sample');
      referencePower += referenceValue * referenceValue;
    }
    if (previous <= 0 && value > 0) crossings++;
    previous = value;
  }
  const rms = Math.sqrt(power / 24000);
  const measuredHz = crossings * 2;
  assert(rms > 0.001, 'Silent or nearly silent audio window at ' + start);
  assert(Math.abs(measuredHz - hz) <= Math.max(4, hz * 0.02), 'Unexpected tone frequency at ' + start);
  let gainRatio;
  if (referencePcm) {
    assert(referencePower > 0, 'Silent reference window');
    gainRatio = rms / Math.sqrt(referencePower / 24000);
    assert(Math.abs(gainRatio / gain - 1) <= 0.05, 'Unexpected gain ratio at ' + start + ': ' + gainRatio);
  }
  windows.push({ start, rms, expectedHz: hz, measuredHz, gainRatio });
}
assert(windows.length > 0, 'No audio windows checked');
for (const segment of segments) {
  assert(windows.some((window) => window.start >= segment.start && window.start + 0.5 <= segment.end),
    'No windows checked for segment at ' + segment.start);
}
console.log(JSON.stringify({ status: 'PASS', file, reference, expectedGain: reference ? gain : undefined, decodedSeconds: pcm.length / 4 / 48000, windows }, null, 2));
