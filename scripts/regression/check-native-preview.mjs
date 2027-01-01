import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function inspectPreview(bytes, width, height) {
  assert(Number.isSafeInteger(width) && width > 0, 'Invalid preview width');
  assert(Number.isSafeInteger(height) && height > 0, 'Invalid preview height');
  assert.equal(bytes.length, width * height * 4, 'RGBA size changed or capture is incomplete');
  let differentPixels = 0;
  for (let offset = 0; offset < bytes.length; offset += 4) {
    if ([0, 1, 2].some(channel => Math.abs(bytes[offset + channel] - bytes[channel]) > 16)) {
      differentPixels++;
    }
  }
  const variedRatio = differentPixels / (width * height);
  assert(variedRatio > 0.01, 'Preview is uniform; moving test fixture expected');
  return { width, height, variedRatio, sha256: createHash('sha256').update(bytes).digest('hex') };
}

export async function checkNativePreview(outputDirectory, expectedProcessId) {
  const get = async (route, options) => {
    const response = await fetch(`http://127.0.0.1:1422/debug/${route}`, {
      ...options, signal: AbortSignal.timeout(20000),
    });
    assert(response.ok, `Native diagnostic ${route}: HTTP ${response.status}`);
    return response;
  };
  const status = await (await get('native_preview_status')).json();
  if (expectedProcessId !== undefined) {
    assert.equal(status.processId, Number(expectedProcessId), 'Wrong native process owns diagnostic port');
  }
  assert(status.lastRequest, 'No presented native request; open the test draft first');
  assert.equal(status.window?.visible, true, 'Native preview window is not visible');
  const bytes = Buffer.from(await (await get('capture_preview_frame', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
  })).arrayBuffer());
  const frame = inspectPreview(bytes, status.lastRequest.width, status.lastRequest.height);
  const report = {
    status, frame,
    verdict: 'READBACK_PASS',
    screenPresentation: 'UNVERIFIED',
    limitation: 'Native readback and window visibility do not prove on-screen composition or screenshot coverage.',
  };
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, 'preview.rgba'), bytes);
  await writeFile(path.join(outputDirectory, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    assert(process.argv[2], 'Usage: node scripts/regression/check-native-preview.mjs OUTPUT_DIRECTORY [EXPECTED_PID]');
    console.log(JSON.stringify(await checkNativePreview(process.argv[2], process.argv[3]), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
