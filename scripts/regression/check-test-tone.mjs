import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const [file, seconds = '7', frequency = '440', reference, expectedGain] = process.argv.slice(2);
if (!file) throw new Error('Usage: node scripts/regression/check-test-tone.mjs FILE [SECONDS FREQUENCY [REFERENCE EXPECTED_GAIN]]');
const duration = Number(seconds);
const hz = Number(frequency);
assert(Number.isFinite(duration) && duration >= 1 && duration <= 120, 'Duration must be 1-120 seconds');
assert(Number.isFinite(hz) && hz >= 20 && hz <= 10000, 'Frequency must be 20-10000 Hz');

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

// This validator is for continuous sine fixtures, not speech or music.
const windows = [];
for (let start = 0.25; start + 0.5 <= duration - 0.1; start += 0.5) {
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
  windows.push({ start, rms, measuredHz, gainRatio });
}
assert(windows.length > 0, 'No audio windows checked');
console.log(JSON.stringify({ status: 'PASS', file, reference, expectedGain: reference ? gain : undefined, decodedSeconds: pcm.length / 4 / 48000, windows }, null, 2));
