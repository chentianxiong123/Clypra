import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const directory = process.argv[2];
if (!directory) throw new Error('Usage: node scripts/regression/prepare-audio-library.mjs NEW_DIRECTORY');
const root = resolve(directory);
// Refuse existing directories so fixture setup cannot overwrite user material.
await mkdir(root);
const result = spawnSync('ffmpeg', [
  '-hide_banner', '-loglevel', 'error',
  '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000:duration=2',
  '-f', 'lavfi', '-i', 'sine=frequency=660:sample_rate=48000:duration=3',
  '-f', 'lavfi', '-i', 'sine=frequency=990:sample_rate=48000:duration=2',
  '-filter_complex', '[0:a][1:a][2:a]concat=n=3:v=0:a=1[out]',
  '-map', '[out]', '-c:a', 'pcm_s16le', join(root, 'direction.wav'),
], { encoding: 'utf8', timeout: 30000 });
if (result.error) throw result.error;
if (result.status !== 0) throw new Error(result.stderr);
await writeFile(join(root, 'catalog.json'), JSON.stringify([{
  id: 'diagnostic-direction-v1', name: '分段测试信号（非音乐）',
  category: 'sound-effects', author: '本地功能验收', duration: 7, file: 'direction.wav',
  license: { type: 'public-domain', attributionRequired: false },
  source: { provider: 'local-diagnostic', url: '' }, tags: ['测试', '诊断'],
}], null, 2), { flag: 'wx' });
console.log(root);
