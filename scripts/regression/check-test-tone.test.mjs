import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

test('tone validator checks segment order and retains continuous gain comparisons', () => {
  const directory = mkdtempSync(join(tmpdir(), 'workbench-tone-'));
  const sequence = join(directory, 'sequence.wav');
  const continuous = join(directory, 'continuous.wav');
  const validator = fileURLToPath(new URL('./check-test-tone.mjs', import.meta.url));
  function ffmpeg(args) {
    const result = spawnSync('ffmpeg', ['-v', 'error', ...args], { timeout: 60000 });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, String(result.stderr));
  }
  function check(args) {
    return spawnSync(process.execPath, [validator, ...args], { encoding: 'utf8', timeout: 60000 });
  }
  try {
    ffmpeg([
      '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000:duration=2',
      '-f', 'lavfi', '-i', 'sine=frequency=660:sample_rate=48000:duration=3',
      '-f', 'lavfi', '-i', 'sine=frequency=990:sample_rate=48000:duration=2',
      '-filter_complex', '[0:a][1:a][2:a]concat=n=3:v=0:a=1,areverse[out]',
      '-map', '[out]', '-c:a', 'pcm_s16le', sequence,
    ]);
    const positive = check([sequence, '7', '990@2,660@3,330@2']);
    assert.equal(positive.status, 0, positive.stderr);
    assert.equal(JSON.parse(positive.stdout).windows.length, 11);
    const wrongOrder = check([sequence, '7', '330@2,660@3,990@2']);
    assert.notEqual(wrongOrder.status, 0);
    assert.match(wrongOrder.stderr, /Unexpected tone frequency/);
    const missingSegment = check([sequence, '7', '990@2,660@3']);
    assert.notEqual(missingSegment.status, 0);
    assert.match(missingSegment.stderr, /segment durations must match/);
    ffmpeg(['-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=2',
      '-c:a', 'pcm_s16le', continuous]);
    const legacy = check([continuous, '2', '440', continuous, '1']);
    assert.equal(legacy.status, 0, legacy.stderr);
    assert(JSON.parse(legacy.stdout).windows.every((window) => window.gainRatio === 1));
    const wrongGain = check([continuous, '2', '440', continuous, '0.5']);
    assert.notEqual(wrongGain.status, 0);
    assert.match(wrongGain.stderr, /Unexpected gain ratio/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
