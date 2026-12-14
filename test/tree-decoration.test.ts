import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorService } from '../src/application/EditorService.js';
import { Presenter } from '../src/cli/Presenter.js';
import { CommandDispatcher } from '../src/cli/CommandDispatcher.js';
import { defaults } from '../src/host/defaults.js';
import { PluginManifest } from '../src/host/PluginManifest.js';
import type { TreeDecorationContext, TreeNodeView, PluginContext } from '../src/extensions/index.js';

class TestLabel {
  constructor(readonly name: string) {}
  decorate(node: TreeNodeView, context: TreeDecorationContext) {
    assert(Object.isFrozen(node) && Object.isFrozen(context.current));
    if (this.name === 'bad') return 'invalid\nlabel';
    if (this.name === 'broken') throw new Error('failure');
    return this.name + context.current.children.length;
  }
}

async function setup(names: string[]) {
  const host = await defaults(message => assert.fail(message));
  host.activate('labels', { default: { activate(c: PluginContext) {
    names.forEach(name => c.registerDecorator(new TestLabel(name)));
  } } }, new PluginManifest({ name: 'labels', contributes: { decorators: names } }));
  const errors: string[] = [];
  let source = '';
  const service = new EditorService(host.registry, undefined, undefined, {
    read(path) { if (path === 'missing') throw new Error('missing'); return source; },
    write(path, text) { if (path === 'fail') throw new Error('write failed'); source = text; },
  });
  const presenter = new Presenter(host.registry.all('decorators'), message => errors.push(message));
  const cli = new CommandDispatcher(service, undefined, presenter);
  const run = (line: string) => cli.dispatch(line);
  run('init'); run('create g a'); run('create g b');
  return { service, run, errors };
}

test('ordered decorators cover canvas and subtree, isolate faulty labels and preserve default bytes', async () => {
  const { run, errors } = await setup(['z', 'broken', 'bad', 'a']);
  assert.equal(run('tree'), 'svg (800x600) z2 a2\n├── g#a z2 a2\n└── g#b z2 a2');
  assert.equal(run('tree a'), 'g#a z2 a2');
  assert.equal(errors.length, 8);
  assert.equal(run('show a'), 'g#a  parent=svg');
  assert.equal((await setup([])).run('tree'), 'svg (800x600)\n├── g#a\n└── g#b');
});

test('baseline advances only on successful IO, survives resize and history, resets on init', async () => {
  const { run, service } = await setup([]);
  const state = () => service.getTreeView('a').context;
  assert.equal(state().baseline, undefined);
  run('save kept');
  const saved = state().baseline!;
  assert.deepEqual(state().current, saved);
  assert(Object.isFrozen(saved) && Object.isFrozen(saved.children[0]!.preserved));
  run('set a fill red');
  assert.notDeepEqual(state().current, saved);
  assert.throws(() => run('read missing'), /missing/);
  assert.throws(() => run('save fail'), /write failed/);
  assert.equal(state().baseline, saved);
  run('undo'); assert.deepEqual(state().current, saved);
  run('redo'); assert.notDeepEqual(state().current, saved);
  run('canvas 10 10'); assert.equal(state().baseline, saved);
  assert.equal(service.getHistoryStatus().disabled, true);
  run('read kept'); assert.deepEqual(state().baseline, state().current);
  run('init'); assert.equal(service.getTreeView().context.baseline, undefined);
});
