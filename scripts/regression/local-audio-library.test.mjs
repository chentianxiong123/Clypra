import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startAudioLibrary } from '../local-audio-library.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const item = {
  id: 'signal', name: 'Diagnostic signal', category: 'sound-effects',
  author: 'Local test', duration: 1, file: 'signal.wav',
  license: { type: 'public-domain', attributionRequired: false },
  source: { provider: 'local', url: '' },
};

test('diagnostic fixture command creates a usable catalog and refuses overwrites', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'workbench-catalog-setup-'));
  const directory = join(parent, 'fixture');
  let server;
  try {
    const script = fileURLToPath(new URL('./prepare-audio-library.mjs', import.meta.url));
    const run = () => spawnSync(process.execPath, [script, directory], { encoding: 'utf8', timeout: 35000 });
    const first = run();
    assert.equal(first.status, 0, first.stderr);
    const service = await startAudioLibrary(directory, 0);
    server = service.server;
    const [signal] = await (await fetch(`${service.base}/audio/sound-effects`)).json();
    const response = await fetch(signal.audioUrl);
    assert.equal(response.status, 200);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.subarray(0, 4).toString(), 'RIFF');
    assert(bytes.length > 672000);
    const second = run();
    assert.notEqual(second.status, 0);
    assert.match(second.stderr, /EEXIST/);
  } finally {
    if (server) await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    await rm(parent, { recursive: true, force: true });
  }
});

test('local catalog serves only listed files with CORS and seek support', async () => {
  const root = await mkdtemp(join(tmpdir(), 'workbench-catalog-'));
  let server;
  try {
    await writeFile(join(root, 'catalog.json'), JSON.stringify([item]));
    const bytes = Buffer.from('local diagnostic bytes, not music');
    await writeFile(join(root, 'signal.wav'), bytes);
    await writeFile(join(root, 'private.wav'), 'not listed');
    ({ server } = await startAudioLibrary(root, 0));
    const base = `http://127.0.0.1:${server.address().port}`;
    const response = await fetch(`${base}/audio/sound-effects`, { headers: { Origin: 'http://127.0.0.1:1420' } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), 'http://127.0.0.1:1420');
    const catalog = await response.json();
    assert.equal(catalog.length, 1);
    assert.equal(catalog[0].file, undefined);
    assert.equal(catalog[0].audioUrl, `${base}/files/signal.wav`);
    assert.deepEqual(await (await fetch(`${base}/audio/music`)).json(), []);
    assert.deepEqual(await (await fetch(`${base}/audio/sound-effects/signal`)).json(), catalog[0]);
    assert.equal((await fetch(`${base}/audio/music/signal`)).status, 404);
    const download = await fetch(catalog[0].audioUrl);
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), bytes);
    const range = await fetch(catalog[0].audioUrl, { headers: { Range: 'bytes=6-15' } });
    assert.equal(range.status, 206);
    assert.deepEqual(Buffer.from(await range.arrayBuffer()), bytes.subarray(6, 16));
    const suffix = await fetch(catalog[0].audioUrl, { headers: { Range: 'bytes=-4' } });
    assert.deepEqual(Buffer.from(await suffix.arrayBuffer()), bytes.subarray(-4));
    assert.equal((await fetch(catalog[0].audioUrl, { headers: { Range: 'bytes=999-' } })).status, 416);
    const head = await fetch(catalog[0].audioUrl, { method: 'HEAD' });
    assert.equal(Number(head.headers.get('content-length')), bytes.length);
    assert.equal((await head.arrayBuffer()).byteLength, 0);
    assert.equal((await fetch(`${base}/files/private.wav`)).status, 404);
    assert.equal((await fetch(`${base}/catalog.json`)).status, 404);
    assert.equal((await fetch(catalog[0].audioUrl, { headers: { Origin: 'https://untrusted.example' } })).status, 403);
    assert.equal((await fetch(`${base}/audio/music`, { method: 'POST' })).status, 405);
  } finally {
    if (server) await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    await rm(root, { recursive: true, force: true });
  }
});

test('local catalog rejects traversal and symlinks outside its root', async () => {
  const root = await mkdtemp(join(tmpdir(), 'workbench-catalog-boundary-'));
  const outside = await mkdtemp(join(tmpdir(), 'workbench-catalog-outside-'));
  try {
    await writeFile(join(outside, 'private.wav'), 'private');
    await symlink(join(outside, 'private.wav'), join(root, 'link.wav'));
    await writeFile(join(root, 'catalog.json'), JSON.stringify([{ ...item, file: 'link.wav' }]));
    await assert.rejects(startAudioLibrary(root, 0), /escapes catalog root/);
    await writeFile(join(root, 'catalog.json'), JSON.stringify([{ ...item, id: '../private' }]));
    await assert.rejects(startAudioLibrary(root, 0), /Invalid or duplicate audio ID/);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});
