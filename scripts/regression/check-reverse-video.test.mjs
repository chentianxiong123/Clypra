import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

test('reverse validator accepts reversed motion and rejects unchanged exports', () => {
  const directory = mkdtempSync(join(tmpdir(), 'workbench-reverse-'));
  const forward = join(directory, 'forward.mp4');
  const reversed = join(directory, 'reverse.mp4');
  const validator = fileURLToPath(new URL('./check-reverse-video.mjs', import.meta.url));
  function ffmpeg(args) {
    const result = spawnSync('ffmpeg', ['-v', 'error', ...args], { timeout: 60000 });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, String(result.stderr));
  }
  try {
    ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=160x90:rate=30:duration=2',
      '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', forward]);
    ffmpeg(['-i', forward, '-vf', 'reverse', '-an', '-c:v', 'libx264', '-crf', '18', reversed]);
    const positive = spawnSync(process.execPath, [validator, reversed, forward], { encoding: 'utf8', timeout: 60000 });
    assert.equal(positive.status, 0, positive.stderr);
    assert.equal(JSON.parse(positive.stdout).samples.length, 4);
    const negative = spawnSync(process.execPath, [validator, forward, forward], { encoding: 'utf8', timeout: 60000 });
    assert.notEqual(negative.status, 0);
    assert.match(negative.stderr, /Insufficient motion or unchanged playback/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
