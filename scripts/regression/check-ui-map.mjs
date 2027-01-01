import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const json = async file => JSON.parse(await readFile(file, 'utf8'));

export async function analyzeUiMap(directory, toolkitRoot = process.env.WEB_CLONE_ROOT ?? '../web-clone') {
  const root = resolve(directory);
  const load = file => import(pathToFileURL(resolve(toolkitRoot, file)).href);
  const { inspectBundle } = await load('scripts/materials/bundle.mjs');
  const { convertWebBundle } = await load('scripts/materials/ui-graph.mjs');
  const { discoverScenes } = await load('scripts/ui/scene-discover.mjs');
  const { changes, readFrame } = await load('scripts/recognition/changes.mjs');
  const { report } = await inspectBundle(root);
  if (report.status !== 'PASS') throw new Error('Invalid material evidence: ' + JSON.stringify(report.errors));
  const graph = await convertWebBundle(root, 'target');
  if (!isDeepStrictEqual(graph, await json(join(root, 'graph.json')))) throw new Error('UI graph replay mismatch');
  const manifest = await json(join(root, 'manifest.json'));
  const captures = new Map(manifest.captures.map(c => [c.id, c]));
  const snapshots = new Map(graph.snapshots.map(f => [f.id, f]));
  const transitions = [];
  for (const action of graph.actions) {
    const before = captures.get(action.before), after = captures.get(action.after);
    if (!before || !after) throw new Error('Missing action frames: ' + action.id);
    transitions.push({ action: action.id, before: action.before, after: action.after,
      pixels: changes(await readFrame(join(root, before.files.screenshot)),
        await readFrame(join(root, after.files.screenshot)), {
          beforeSnapshot: snapshots.get(action.before), afterSnapshot: snapshots.get(action.after), target: action.target,
        }) });
  }
  return { schemaVersion: 1, scope: 'BROWSER_STORYLINE_RECORDED_EVIDENCE', replay: 'MATCH',
    captureStatus: manifest.status, frames: graph.snapshots.length, actions: graph.actions.length,
    warnings: report.warnings, scenes: discoverScenes(graph), transitions,
    causality: 'UNPROVEN', nativeExport: 'NOT_TESTED', referenceAlignment: 'NOT_TESTED' };
}

export async function main(args) {
  if (args.length !== 1) throw new Error('Expected a ui-map recording directory');
  const result = await analyzeUiMap(args[0]);
  if (!isDeepStrictEqual(result, await json(join(resolve(args[0]), 'ui-map-analysis.json')))) {
    throw new Error('UI map analysis replay mismatch');
  }
  console.log(JSON.stringify({ replay: 'MATCH', frames: result.frames, actions: result.actions,
    changed: result.transitions.filter(t => t.pixels.status === 'CHANGED').length,
    captureStatus: result.captureStatus, warnings: result.warnings, nativeExport: result.nativeExport }));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
