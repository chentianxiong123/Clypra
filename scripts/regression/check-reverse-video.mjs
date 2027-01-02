import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const [file, reference, startArg = '0', durationArg = '2', fpsArg = '30'] = process.argv.slice(2);
assert(file && reference, 'Usage: node scripts/regression/check-reverse-video.mjs FILE FORWARD_REFERENCE [START DURATION FPS]');
const start = Number(startArg);
const duration = Number(durationArg);
const fps = Number(fpsArg);
assert(Number.isFinite(start) && start >= 0, 'Invalid segment start');
assert(Number.isFinite(duration) && duration >= 1 && duration <= 30, 'Duration must be 1-30 seconds');
assert(Number.isFinite(fps) && fps >= 1 && fps <= 120, 'FPS must be 1-120');
const count = Math.round(duration * fps);
const frameBytes = 160 * 90;

// Use a moving fixture and matching compositions; time-varying overlays can invalidate this comparison.
function decode(path) {
  const result = spawnSync('ffmpeg', [
    '-v', 'error', '-ss', String(start), '-i', path, '-an',
    '-vf', `fps=${fps},scale=160:90,format=gray`,
    '-frames:v', String(count), '-f', 'rawvideo', 'pipe:1',
  ], { timeout: 60000, maxBuffer: 64 * 1024 * 1024 });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, String(result.stderr));
  assert.equal(result.stdout.length, count * frameBytes, 'Missing segment frames');
  return result.stdout;
}

function distance(a, ai, b, bi) {
  let sum = 0;
  for (let i = 0; i < frameBytes; i++) {
    sum += Math.abs(a[ai * frameBytes + i] - b[bi * frameBytes + i]);
  }
  return sum / frameBytes;
}

const actual = decode(file);
const forward = decode(reference);
const samples = [0.15, 0.35, 0.6, 0.75].map((fraction) => {
  const frame = Math.floor(count * fraction);
  const expected = count - 1 - frame;
  // Exporters may resolve the reverse endpoint to either adjacent source frame.
  const reverseError = Math.min(...[-1, 0, 1]
    .map((offset) => expected + offset)
    .filter((index) => index >= 0 && index < count)
    .map((index) => distance(actual, frame, forward, index)));
  const unchangedError = distance(actual, frame, forward, frame);
  assert(unchangedError > 2, 'Insufficient motion or unchanged playback at frame ' + frame);
  assert(reverseError < 3 && reverseError < unchangedError * 0.65,
    'Reverse order not established at frame ' + frame + ': ' + JSON.stringify({ reverseError, unchangedError }));
  return { frame, reverseError, unchangedError };
});
console.log(JSON.stringify({ status: 'PASS', file, reference, start, duration, fps, samples }, null, 2));
