import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve, relative, isAbsolute, extname } from 'node:path';
import { pathToFileURL } from 'node:url';

const categories = ['music', 'sound-effects', 'transitions', 'ambient', 'ui-interface'];
const types = { '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.flac': 'audio/flac' };
const origins = new Set(['http://127.0.0.1:1420', 'http://localhost:1420', 'http://tauri.localhost', 'tauri://localhost']);

// Only manifest-listed, real files inside the supplied root are exposed. No directory listing.
export async function startAudioLibrary(directory, port = 8099) {
  const root = await realpath(directory);
  const manifest = JSON.parse(await readFile(resolve(root, 'catalog.json'), 'utf8'));
  if (!Array.isArray(manifest)) throw new Error('catalog.json must be an array');
  const entries = new Map();
  for (const record of manifest) {
    const { file, ...item } = record;
    if (typeof item.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(item.id) || entries.has(item.id)) throw new Error('Invalid or duplicate audio ID');
    if (!categories.includes(item.category) || !item.name?.trim() || !item.author?.trim() ||
        !Number.isFinite(item.duration) || item.duration <= 0 || !item.license?.type ||
        typeof item.license.attributionRequired !== 'boolean' || !item.source?.provider) {
      throw new Error(`Missing audio metadata: ${item.id}`);
    }
    if (typeof file !== 'string' || isAbsolute(file)) throw new Error('Expected relative audio file');
    const path = await realpath(resolve(root, file));
    const rel = relative(root, path);
    if (rel === '..' || rel.startsWith('../') || isAbsolute(rel)) throw new Error('Audio file escapes catalog root');
    const info = await stat(path);
    const type = types[extname(path).toLowerCase()];
    if (!info.isFile() || !info.size || !type) throw new Error(`Invalid audio file: ${file}`);
    entries.set(item.id, { item, path, size: info.size, type });
  }

  let base;
  const server = createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body));
    };
    try {
      res.setHeader('Vary', 'Origin');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      const origin = req.headers.origin;
      if (origin && !origins.has(origin)) return send(403, { error: 'Origin not allowed' });
      if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD');
        return send(405, { error: 'Read-only catalog' });
      }
      const pathname = new URL(req.url, base).pathname;
      const toItem = ({ item }) => ({ ...item, audioUrl: `${base}/files/${item.id}${extname(entries.get(item.id).path)}` });
      const match = pathname.match(/^\/audio\/([^/]+)(?:\/([^/]+))?$/);
      if (match && categories.includes(match[1])) {
        const [, category, id] = match;
        if (!id) return send(200, [...entries.values()].filter(entry => entry.item.category === category).map(toItem));
        const entry = entries.get(id);
        return entry?.item.category === category ? send(200, toItem(entry)) : send(404, { error: 'Audio not found' });
      }
      const fileMatch = pathname.match(/^\/files\/([a-zA-Z0-9_-]+)(\.[a-zA-Z0-9]+)$/);
      const entry = fileMatch && entries.get(fileMatch[1]);
      if (!entry || extname(entry.path) !== fileMatch[2]) return send(404, { error: 'Not found' });
      // Recheck symlinks in case a listed file was replaced after startup.
      if (await realpath(entry.path) !== entry.path) return send(404, { error: 'File changed' });
      const size = (await stat(entry.path)).size;
      let start = 0;
      let end = size - 1;
      let status = 200;
      if (req.headers.range) {
        const range = req.headers.range.match(/^bytes=(\d*)-(\d*)$/);
        if (range && (range[1] || range[2])) {
          start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
          end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
        } else start = size;
        if (start > end || start >= size || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)) {
          res.setHeader('Content-Range', `bytes */${size}`);
          return send(416, { error: 'Invalid range' });
        }
        status = 206;
        res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
      }
      res.writeHead(status, { 'Content-Type': entry.type, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes' });
      if (req.method === 'HEAD') return res.end();
      const stream = createReadStream(entry.path, { start, end });
      stream.on('error', () => res.destroy());
      res.on('close', () => stream.destroy());
      stream.pipe(res);
    } catch {
      if (!res.headersSent) send(404, { error: 'Catalog file unavailable' });
      else res.destroy();
    }
  });
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', ok); });
  base = `http://127.0.0.1:${server.address().port}`;
  return { server, base };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [directory, port = '8099'] = process.argv.slice(2);
  if (!directory) throw new Error('Usage: node scripts/local-audio-library.mjs DIRECTORY [PORT]');
  const { base } = await startAudioLibrary(directory, Number(port));
  console.log(`Local audio catalog: ${base} (read-only, loopback only)`);
}
