import { EditRequests } from '../src/application/EditRequests.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { PluginHost } from '../src/host/PluginHost.js';
import { PluginManifest } from '../src/host/PluginManifest.js';
import type { AttributeHandler, Plugin, PluginContext, ShapeProvider, TreeDecorator } from '../src/extensions/index.js';
import { RectShape } from '../plugins/builtin-shapes/RectShape.js';
import { ProbeCommand } from '../plugins/test-probe/ProbeCommand.js';

class TestProvider implements ShapeProvider {
  readonly type = 'probe';
  readonly displayType = 'probe';
  describeCreation() { return { parameters: [] }; }
  editableKind() { return undefined; }
  describeSvg() { return { tag: 'rect', priority: 'extension', content: 'empty', numericAttributes: [] } as const; }
  create() { return { shape: new RectShape('r', 1, 2, 3, 4) }; }
  matchesSvg() { return true; }
  fromSvg() { return this.create().shape; }
  toSvg() { return { tag: 'rect', attributes: {} }; }
}

class TestHandler implements AttributeHandler {
  readonly name = 'probe';
  handles() { return true; }
  apply() { return { summary: 'handled' }; }
}

class TestDecorator implements TreeDecorator {
  constructor(readonly name: string) {}
  decorate() { return this.name; }
}

const canvas = { width: 1, height: 1, preserved: {}, children: [] };
const queries = {
  edits: new EditRequests(),
  getTreeView: (): never => assert.fail(), getCanvasSize: (): never => assert.fail(),
  getDocument: () => canvas,
  getShapeView: (): never => { throw new Error('empty'); },
  getCreationTypes: () => [],
  getHelpSyntaxes: () => [],
  getCreationDescription: () => ({ parameters: [] }),
};

function fixture() {
  const errors: string[] = [];
  const host = new PluginHost(message => errors.push(message));
  function activate(contributes: unknown, action: Plugin['activate']) {
    host.activate('fixture', { default: { activate: action } }, new PluginManifest({ name: 'demo', contributes }));
  }
  return { host, errors, activate };
}

test('four extension categories have independent names, ordered lookups and scoped registration', () => {
  const { host, errors, activate } = fixture();
  const before = host.registry;
  let retained: PluginContext | undefined;
  activate({ commands: ['probe'], shapes: ['probe'], decorators: ['z', 'probe'], attributes: ['probe'] }, ctx => {
    retained = ctx;
    assert(Object.isFrozen(ctx));
    ctx.registerCommand(new ProbeCommand('ok'));
    ctx.registerShape(new TestProvider());
    ctx.registerAttribute(new TestHandler());
    ctx.registerDecorator(new TestDecorator('probe'));
    ctx.registerDecorator(new TestDecorator('z'));
    assert.equal(host.registry, before);
  });
  assert.deepEqual(errors, []);
  for (const key of ['commands', 'shapes', 'attributes', 'decorators'] as const) {
    assert.equal(before.get(key, 'probe'), undefined);
    assert.deepEqual(before.all(key), []);
    assert(Object.isFrozen(host.registry.all(key)));
  }
  const registry = host.registry;
  assert.deepEqual(registry.get('commands', 'probe')!.execute([], queries), { kind: 'lines', value: ['ok', '1'] });
  const provider = registry.get('shapes', 'probe')!;
  const { shape } = provider.create({ type: 'probe', id: 'r', attributes: {} }, { create: () => assert.fail() });
  assert.equal(shape.id, 'r');
  const handler = registry.get('attributes', 'probe')!;
  assert(handler.handles({ id: 'r', type: 'rect', displayType: 'rect', attributes: {}, preserved: {},
    parentId: undefined, isContainer: false, children: [] }, 'x'));
  assert.equal(handler.apply({ findShape: () => shape }, 'r', 'x', '1').summary, 'handled');
  assert.deepEqual(registry.all('decorators').map(d => d.decorate(canvas, { current: canvas, baseline: undefined })), ['probe', 'z']);
  assert.throws(() => retained!.registerDecorator(new TestDecorator('late')), /context closed/);
});

test('caught duplicates against committed or staged names poison the whole transaction', () => {
  const { host, errors, activate } = fixture();
  activate({ decorators: ['old'] }, c => c.registerDecorator(new TestDecorator('old')));
  const before = host.registry;
  for (const name of ['old', 'new']) {
    activate({ commands: ['probe'], decorators: ['new'] }, c => {
      c.registerCommand(new ProbeCommand('lost'));
      c.registerDecorator(new TestDecorator('new'));
      try { c.registerDecorator(new TestDecorator(name)); } catch { /* intentional */ }
    });
    assert.equal(host.registry, before);
    assert.equal(errors.at(-1), 'error: duplicate registration: decorators/' + name);
  }
  activate({ commands: ['probe'] }, c => c.registerCommand(new ProbeCommand('ok')));
  assert(host.registry.get('commands', 'probe'));
  assert(host.registry.get('decorators', 'old'));
});

test('manifest compares categories and names, rejects malformed declarations', () => {
  const { host, errors, activate } = fixture();
  for (const contributes of [null, [], { other: [] }, { commands: 'x' }, { shapes: ['a', 'a'] }, { attributes: [''] }]) {
    assert.throws(() => new PluginManifest({ name: 'x', contributes }), /invalid/);
  }
  for (const wrong of [{ attributes: ['probe'] }, { commands: ['other'] }]) {
    activate(wrong, c => c.registerCommand(new ProbeCommand('x')));
    assert.equal(host.registry.get('commands', 'probe'), undefined);
  }
  assert.deepEqual(errors, ['attributes/probe', 'commands/other'].map(key =>
    'error: plugin manifest mismatch: demo (declared: ' + key + ', registered: commands/probe)'));
});

test('activation throw, invalid contribution and async activation all discard staged entries', async () => {
  const { host, errors, activate } = fixture();
  const before = host.registry;
  activate({}, c => { c.registerAttribute(new TestHandler()); throw new Error('bad\noption'); });
  activate({}, c => {
    try { c.registerCommand({ ...new ProbeCommand('bad'), minArgs: -1, execute: () => ({ kind: 'empty' }) }); } catch {}
  });
  activate({}, async c => {
    c.registerAttribute(new TestHandler());
    await Promise.resolve();
    c.registerDecorator(new TestDecorator('late'));
  });
  await Promise.resolve();
  assert.equal(host.registry, before);
  assert.deepEqual(errors, ['bad option', 'invalid command', 'activation must be synchronous and return void']
    .map(reason => 'error: plugin failed to activate: demo (' + reason + ')'));
});

test('a rejected asynchronous provider description rolls back earlier registrations', () => {
  const { host, errors, activate } = fixture();
  const before = host.registry;
  activate({ decorators: ['x'], shapes: ['probe'] }, c => {
    c.registerDecorator(new TestDecorator('x'));
    const provider = new TestProvider();
    Object.assign(provider, { async describeSvg() { throw new Error('late failure'); } });
    c.registerShape(provider);
  });
  assert.equal(host.registry, before);
  assert.match(errors.join(''), /plugin callback must be synchronous/);
});
