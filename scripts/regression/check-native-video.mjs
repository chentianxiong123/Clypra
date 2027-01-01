import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const [file, seconds = '4', width = '1280', height = '720', fps = '30'] = process.argv.slice(2);
if (!file) throw new Error('Usage: node scripts/regression/check-native-video.mjs FILE [SECONDS WIDTH HEIGHT FPS]');
const expected = [seconds, width, height, fps].map(Number);
assert(expected.every(value => Number.isFinite(value) && value > 0), 'Expected values must be positive numbers');

function run(binary, args, encoding = 'utf8') {
  const candidates = [binary, ...['/opt/local', '/opt/homebrew', '/usr/local'].map(prefix => prefix + '/bin/' + binary)];
  for (const candidate of candidates) {
    if (candidate !== binary && !existsSync(candidate)) continue;
    const result = spawnSync(candidate, args, { encoding, timeout: 60000, maxBuffer: 16 * 1024 * 1024 });
    if (result.error?.code === 'ENOENT') continue;
    if (result.error) throw result.error;
    assert.equal(result.status, 0, String(result.stderr));
    return result.stdout;
  }
  throw new Error(binary + ' not found');
}

const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=codec_name,width,height,r_frame_rate,nb_read_frames,duration', '-of', 'json', file]));
const stream = probe.streams[0];
assert(stream, 'Missing video stream');
assert.equal(stream.codec_name, 'h264');
assert.equal(stream.width, expected[1]);
assert.equal(stream.height, expected[2]);
const [numerator, denominator] = stream.r_frame_rate.split('/').map(Number);
assert(Math.abs(numerator / denominator - expected[3]) < 0.001, 'Unexpected frame rate');
assert(Math.abs(Number(stream.duration) - expected[0]) <= 1 / expected[3], 'Unexpected duration');
assert.equal(Number(stream.nb_read_frames), Math.round(expected[0] * expected[3]));

// Decode frames on both sides of the clip: a container alone is not proof of usable output.
const frames = [0.25, 0.75].map(fraction => run('ffmpeg', [
  '-v', 'error', '-ss', String(expected[0] * fraction), '-i', file,
  '-frames:v', '1', '-vf', 'scale=64:36', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1',
], null));
for (const frame of frames) {
  assert.equal(frame.length, 64 * 36 * 3, 'Incomplete decoded frame');
  let minimum = 255;
  let maximum = 0;
  for (const value of frame) { minimum = Math.min(minimum, value); maximum = Math.max(maximum, value); }
  assert(maximum - minimum > 32, 'Frame is blank or nearly uniform');
}
assert(!frames[0].equals(frames[1]), 'Expected moving fixture, got identical sampled frames');
console.log(JSON.stringify({ status: 'PASS', file, video: stream, decodedSamples: frames.length }, null, 2));
