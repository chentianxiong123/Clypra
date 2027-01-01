import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkNativePreview, inspectPreview } from './check-native-preview.mjs';

test('accepts spatially varied RGBA fixture and records its digest', () => {
  const bytes = Buffer.from([255, 0, 0, 255, 0, 255, 0, 255]);
  const frame = inspectPreview(bytes, 2, 1);
  assert.equal(frame.variedRatio, 0.5);
  assert.match(frame.sha256, /^[a-f0-9]{64}$/);
});

test('rejects black and uniform colored frames, regardless of alpha', () => {
  for (const bytes of [Buffer.alloc(8), Buffer.from([255, 0, 0, 0, 255, 0, 0, 255])]) {
    assert.throws(() => inspectPreview(bytes, 2, 1), /uniform/);
  }
});

test('rejects incomplete captures and invalid geometry', () => {
  assert.throws(() => inspectPreview(Buffer.alloc(4), 2, 1), /incomplete/);
  for (const width of [0, -1, 0.5, NaN]) {
    assert.throws(() => inspectPreview(Buffer.alloc(4), width, 1), /width/);
  }
});

test('writes reusable evidence without claiming screen presentation', async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'native-preview-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const bytes = Buffer.from([255, 0, 0, 255, 0, 255, 0, 255]);
  const status = { processId: 123, window: { visible: true }, lastRequest: { width: 2, height: 1 } };
  t.mock.method(globalThis, 'fetch', async url => new Response(
    url.endsWith('native_preview_status') ? JSON.stringify(status) : bytes,
  ));
  const report = await checkNativePreview(directory, 123);
  assert.equal(report.verdict, 'READBACK_PASS');
  assert.equal(report.screenPresentation, 'UNVERIFIED');
  assert.deepEqual(await readFile(path.join(directory, 'preview.rgba')), bytes);
  assert.deepEqual(JSON.parse(await readFile(path.join(directory, 'report.json'), 'utf8')), report);
});

test('rejects stale process, absent request, hidden window and HTTP error before capture', async t => {
  const status = { processId: 123, window: { visible: true }, lastRequest: { width: 2, height: 1 } };
  let calls = 0;
  let response = () => new Response(JSON.stringify(status));
  t.mock.method(globalThis, 'fetch', async () => { calls++; return response(); });
  await assert.rejects(checkNativePreview('/unused', 456), /Wrong native process/);
  status.lastRequest = null;
  await assert.rejects(checkNativePreview('/unused', 123), /No presented/);
  status.lastRequest = { width: 2, height: 1 };
  status.window.visible = false;
  await assert.rejects(checkNativePreview('/unused', 123), /not visible/);
  response = () => new Response('unavailable', { status: 500 });
  await assert.rejects(checkNativePreview('/unused', 123), /HTTP 500/);
  assert.equal(calls, 4);
});
