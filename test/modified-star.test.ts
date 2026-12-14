import assert from 'node:assert/strict';
import test from 'node:test';
import { ModifiedStarDecorator } from '../plugins/tree-star/ModifiedStarDecorator.js';
import type { CanvasView, ReadonlyShapeView } from '../src/extensions/index.js';
import { EditorService } from '../src/application/EditorService.js';
import { CommandDispatcher } from '../src/cli/CommandDispatcher.js';
import { defaults } from '../src/host/defaults.js';
import { PluginLoader } from '../src/host/PluginLoader.js';

test('standalone star compares real types and metadata independently of key insertion order', () => {
  const star = new ModifiedStarDecorator();
  const node: ReadonlyShapeView = { id: 'a', parentId: undefined, type: 'g', displayType: 'g', isContainer: true,
    attributes: { fill: 'red', stroke: 'blue' }, preserved: { opacity: '1' }, children: [] };
  const baseline: CanvasView = { width: 10, height: 20, children: [node], preserved: {} };
  for (const [patch, tag] of [
    [{ attributes: { stroke: 'blue', fill: 'red' } }, undefined],
    [{ preserved: { opacity: '0.5' } }, '*'],
    [{ type: 'custom' }, '*'],
  ] as const) {
    const child = { ...node, ...patch };
    const current = { ...baseline, children: [child] };
    const context = { current, baseline };
    assert.equal(star.decorate(child, context), tag);
    assert.equal(star.decorate(current, context), tag);
  }
  const current = { ...baseline, preserved: { opacity: '0.5' } };
  assert.equal(star.decorate(current, { current, baseline }), '*');
  assert.equal(star.decorate(node, { current, baseline }), undefined);
});

async function editor() {
  const host = await defaults(message => assert.fail(message));
  await new PluginLoader(host).loadCode([{ module: './plugins/tree-star',
    load: () => import('../plugins/tree-star/index.js') }]);
  let source = '';
  const service = new EditorService(host.registry, undefined, undefined, {
    read(path) { if (path !== 'doc') throw new Error('read failed'); return source; },
    write(path, xml) { if (path !== 'doc') throw new Error('write failed'); source = xml; },
  });
  const cli = new CommandDispatcher(service);
  const run = (line: string) => cli.dispatch(line);
  const stars = () => run('tree').split('\n').filter(line => line.endsWith(' *'))
    .map(line => /#(\w+)/.exec(line)?.[1] ?? 'svg');
  run('init');
  return { run, stars, service, star: host.registry.get('decorators', 'modified-star')! };
}

test('save, read, failed IO, no-op edits, undo, redo, resize and reinit reflect content only', async () => {
  const { run, stars, service } = await editor();
  assert.deepEqual(stars(), ['svg']);
  run('create g p'); run('create g q in p'); run('create g a in q'); run('create g b in q');
  assert.deepEqual(stars(), ['svg', 'p', 'q', 'a', 'b']);
  run('set a fill red'); run('save doc');
  assert.deepEqual(stars(), []);
  run('set a fill red'); assert.deepEqual(stars(), []);
  run('set a fill blue');
  const path = ['svg', 'p', 'q', 'a'];
  assert.deepEqual(stars(), path);
  assert.equal(run('tree q'), 'g#q *\n├── g#a fill=blue *\n└── g#b');
  assert.throws(() => run('save bad'), /write failed/);
  assert.throws(() => run('read bad'), /read failed/);
  assert.throws(() => run('set a unknown 1'), /unknown attribute/);
  assert.deepEqual(stars(), path);
  run('undo'); assert.deepEqual(stars(), []);
  const history = service.getHistoryStatus();
  run('tree'); run('show a'); run('help');
  assert.deepEqual(service.getHistoryStatus(), history);
  run('redo'); assert.deepEqual(stars(), path);
  run('set a fill red'); assert.deepEqual(stars(), []);
  run('create g c in q'); assert.deepEqual(stars(), ['svg', 'p', 'q', 'c']);
  run('read doc'); assert.deepEqual(stars(), []);
  run('canvas 10 20'); assert.deepEqual(stars(), ['svg']);
  run('canvas 800 600'); assert.deepEqual(stars(), []);
  run('init'); assert.deepEqual(stars(), ['svg']);
});

test('reorder marks parent only, deletion and reparenting propagate along affected paths', async () => {
  const { run, stars } = await editor();
  for (const line of ['create g p', 'create g q', 'create g a in p', 'create g b in p', 'save doc']) run(line);
  run('front a'); assert.deepEqual(stars(), ['svg', 'p']);
  run('undo'); assert.deepEqual(stars(), []);
  run('delete a'); assert.deepEqual(stars(), ['svg', 'p']);
  run('undo'); run('addto q a');
  assert.deepEqual(stars(), ['svg', 'p', 'q', 'a']);
  run('undo'); assert.deepEqual(stars(), []);
  run('front p'); assert.deepEqual(stars(), ['svg']);
});

test('two live sessions with the same ids have independent cache and baselines', async () => {
  const a = await editor(), b = await editor();
  assert.notEqual(a.star, b.star);
  for (const e of [a, b]) { e.run('create g same'); e.run('save doc'); }
  a.run('set same fill red');
  assert.deepEqual(b.stars(), []);
  b.run('set same fill blue'); b.run('save');
  assert.deepEqual(a.stars(), ['svg', 'same']);
  a.run('undo'); b.run('set same fill red');
  assert.deepEqual(a.stars(), []);
  assert.deepEqual(b.stars(), ['svg', 'same']);
});
