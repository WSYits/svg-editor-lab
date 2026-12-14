import assert from 'node:assert/strict';
import test from 'node:test';
import { EditorService } from '../src/application/EditorService.js';
import { CommandDispatcher } from '../src/cli/CommandDispatcher.js';
import { assemble } from '../src/host/defaults.js';
import { PluginManifest } from '../src/host/PluginManifest.js';
import type { PluginContext } from '../src/extensions/index.js';
import { BoxShape } from '../plugins/shape-box/BoxShape.js';

const create = 'create box n 120 100 160 60 "开始"';
async function editor(files = new Map<string, string>(), args: string[] = [], extra?: (c: PluginContext) => void) {
  const host = await assemble(args);
  if (extra) host.activate('fixture', { default: { activate: extra } },
    new PluginManifest({ name: 'fixture', contributes: { attributes: ['test'] } }));
  const service = new EditorService(host.registry, undefined, undefined, {
    read: path => files.get(path)!, write(path, content) { files.set(path, content); },
  });
  const cli = new CommandDispatcher(service);
  const run = (line: string) => cli.dispatch(line);
  const state = () => [service.getTreeView(), service.defaultSavePath, service.getHistoryStatus()];
  const attr = (id: string, name: string) => service.getShapeView(id).attributes[name];
  run('init');
  return { run, state, service, attr };
}

test('box creation rejects all subtree collisions, invalid parameters and missing parents atomically', async () => {
  for (const id of ['n', 'n-rect', 'n-label']) {
    const { run, state } = await editor();
    run('create g root'); run('create g ' + id + ' in root'); run('create g later'); run('undo');
    const before = state();
    assert.throws(() => run(create), { message: 'id already exists: ' + id });
    assert.throws(() => run('create box x 0 0 -1 2 "x"'), /nonnegative/);
    assert.throws(() => run('create box x 0 0 1 2 "x" in missing'), /no such container/);
    assert.deepEqual(state(), before);
    run('redo');
  }
});

test('nested box preserves membership during group, geometry, reordering, deletion and restoration', async () => {
  const { run, service, state, attr } = await editor();
  assert.match(run('help'), /create box <id> <x> <y> <w> <h> <label>/);
  run(create);
  assert.throws(() => run('ungroup n'), { message: 'cannot ungroup composite shape: n' });
  run('create box sub 0 0 80 20 "child" in n');
  run('create g other'); run('group scene n other');
  assert.equal(run('stats'), 'rect: 2  text: 2  (total 4, containers 4)');
  const before = state();
  for (const line of ['delete n-rect', 'delete sub-label', 'group bad n-label other', 'group bad n-label n-rect',
    'addto other n-rect', 'addto n sub-label', 'addto sub n-label']) {
    assert.throws(() => run(line), /invalid box structure/);
    assert.deepEqual(state(), before);
  }
  assert.throws(() => run('ungroup sub'), /cannot ungroup composite shape: sub/);
  run('front n-rect'); run('set n fill red');
  assert.equal(attr('n-rect', 'fill'), 'red');
  run('move n 2 3');
  assert.equal(attr('sub-label', 'x'), 12);
  assert.equal(attr('n-label', 'y'), 138);
  run('scale n 2');
  assert.equal(attr('sub-rect', 'width'), 160);
  assert.equal(attr('n-rect', 'x'), 244);
  const tree = service.getDocument();
  run('delete n');
  assert.equal(service.getDocumentSnapshot()!.findById('sub-label'), undefined);
  run('undo'); assert.deepEqual(service.getDocument(), tree);
  assert(service.getDocumentSnapshot()!.findById('sub') instanceof BoxShape);
  run('redo'); assert.equal(service.getDocumentSnapshot()!.findById('n'), undefined);
  run('undo'); run('addto other sub');
  assert.equal(service.getShapeView('sub').parentId, 'other');
});

test('box geometry restores earlier parts on overflow including direct domain calls', async () => {
  const { run, service, state } = await editor();
  run(create); run('set n-label x 1e308');
  const before = state();
  assert.throws(() => run('scale n 2'), /finite/);
  assert.deepEqual(state(), before);
  const box = service.getDocumentSnapshot()!.findById('n')!;
  const attributes = box.children.map(child => child.getAttributes());
  assert.throws(() => box.scale(2), /finite/);
  assert.deepEqual(box.children.map(child => child.getAttributes()), attributes);
});

test('box fill and label each form one undo unit, ordinary attributes retain their rules', async () => {
  const { run, service, attr } = await editor();
  run(create);
  assert.equal(run('set n fill #f5a623'), 'box#n fill propagated to n-rect');
  assert.equal(attr('n', 'fill'), undefined);
  run('undo'); assert.equal(attr('n-rect', 'fill'), '#4a90d9');
  run('redo'); assert.equal(attr('n-rect', 'fill'), '#f5a623');
  assert.equal(run('set n label "处理数据 v2"'), 'box#n label updated: "处理数据 v2"');
  run('undo'); assert.equal(attr('n-label', 'text'), '开始');
  assert.equal(attr('n-rect', 'fill'), '#f5a623');
  run('redo'); assert.equal(attr('n-label', 'text'), '处理数据 v2');
  assert.equal(service.getHistoryStatus().undoCount, 3);
  run('set n stroke-width 2'); assert.equal(attr('n', 'stroke-width'), 2);
  run('set n-rect fill green'); assert.equal(attr('n-rect', 'fill'), 'green');
  assert.throws(() => run('set n-rect label bad'), /unknown attribute: label/);
  assert.throws(() => run('set n width 4'), /unknown attribute: width/);
});

test('conflicting fill and partially failing handler preserve redo, path and saved baseline', async () => {
  const { run, state, attr } = await editor(undefined, [], c => c.registerAttribute({
    name: 'test',
    handles: (shape, name) => shape.type === 'box' && ['fill', 'stroke'].includes(name),
    apply(ctx, id) {
      ctx.findShape(id + '-rect')!.setAttribute('fill', 'blue');
      throw new Error('partial failure');
    },
  }));
  run(create); run('save kept'); run('set n label new'); run('undo');
  const before = state();
  assert.throws(() => run('set n fill red'), /ambiguous attribute handler: n\/fill/);
  assert.throws(() => run('set n stroke red'), /partial failure/);
  assert.deepEqual(state(), before);
  run('redo'); assert.equal(attr('n-label', 'text'), 'new');
});

test('nested SVG round trip retains edits, metadata, order and ordinary g fallback without the provider', async () => {
  const files = new Map<string, string>();
  const { run, service, attr } = await editor(files);
  run(create); run('create box sub 4 8 16 32 "" in n'); run('create g extra in n');
  run('set sub label "A & <B>"'); run('set n fill red'); run('set n stroke-width 2');
  run('set n-label x 600'); run('front n-rect'); run('save original');
  const xml = files.get('original')!;
  assert.match(xml, /<g id="n"[^>]*data-kind="box"/);
  assert.match(xml, /A &amp; &lt;B/);
  assert.doesNotMatch(xml, /<box| label="/);
  files.set('styled', xml.replace('<g id="n"', '<g id="n" opacity="0.7" fill="green"'));
  run('read styled');
  assert.equal(attr('n', 'fill'), 'green');
  assert.equal(attr('n-label', 'x'), 600);
  assert.equal(attr('sub-label', 'text'), 'A & <B>');
  const restored = service.getDocument();
  assert.equal(restored.children[0]!.preserved.opacity, '0.7');
  assert.deepEqual(restored.children[0]!.children.map(node => node.id), ['n-label', 'sub', 'extra', 'n-rect']);
  run('set n fill blue'); assert.equal(attr('n', 'fill'), 'green');
  assert.equal(attr('n-rect', 'fill'), 'blue');
  run('undo'); assert.deepEqual(service.getDocument(), restored);
  run('save second');
  const off = await editor(files, ['--builtins']);
  off.run('read second');
  assert.equal(off.service.getShapeView('n').type, 'g');
  assert.equal(off.service.getShapeView('sub').type, 'g');
  assert.equal(off.service.getShapeView('sub').preserved['data-kind'], 'box');
  assert.throws(() => off.run('set n label no'), /unknown attribute: label/);
  off.run('set n fill black'); assert.equal(off.attr('n-rect', 'fill'), 'red');
  off.run('undo'); off.run('save fallback');
  run('read fallback'); assert.deepEqual(service.getDocument(), restored);
  off.run('delete n-label'); off.run('save broken');
  assert.throws(() => run('read broken'), /invalid box structure/);
  assert.deepEqual(service.getDocument(), restored);
});

test('marked malformed SVG and duplicate IDs cannot replace a live session or its history', async () => {
  const files = new Map<string, string>();
  const { run, state } = await editor(files);
  run(create); run('save kept'); run('move n 4 8'); run('undo');
  const before = state();
  const rect = '<rect id="n-rect" x="1" y="1" width="2" height="3"/>';
  const text = '<text id="n-label" x="1" y="2">title</text>';
  const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><g id="n" data-kind="box">${body}</g></svg>`;
  for (const body of [rect, text, rect + '<g id="n-label"/>', '<g id="n-rect"/>' + text, rect + '<g>' + text + '</g>']) {
    files.set('bad', svg(body));
    assert.throws(() => run('read bad'), /invalid box structure: n/);
    assert.deepEqual(state(), before);
  }
  files.set('dup', svg(rect + text + rect));
  const off = await editor(files, ['--builtins']);
  for (const execute of [run, off.run]) assert.throws(() => execute('read dup'), /id already exists: n-rect/);
  assert.deepEqual(state(), before);
  run('redo');
});
