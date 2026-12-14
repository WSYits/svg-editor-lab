import assert from 'node:assert/strict';
import test from 'node:test';
import { EditorService } from '../src/application/EditorService.js';
import { CommandDispatcher } from '../src/cli/CommandDispatcher.js';
import { defaults } from '../src/host/defaults.js';
import { PluginManifest } from '../src/host/PluginManifest.js';
import type { AttributeContext, AttributeHandler, PluginContext, ReadonlyShapeView } from '../src/extensions/index.js';
import { ProbeCommand } from '../plugins/test-probe/ProbeCommand.js';

async function editor(contributes: object, activate: (context: PluginContext) => void) {
  const host = await defaults(message => assert.fail(message));
  host.activate('test', { default: { activate } }, new PluginManifest({ name: 'test', contributes }));
  const service = new EditorService(host.registry);
  const cli = new CommandDispatcher(service);
  return { service, run: (line: string) => cli.dispatch(line) };
}

test('registered command participates in help, arity, multiline output and disabled behavior', async () => {
  const { run, service } = await editor({ commands: ['probe'] }, c => c.registerCommand(new ProbeCommand('one')));
  assert.equal(run('probe'), 'one\n1');
  assert.match(run('help'), /^probe$/m);
  assert.throws(() => run('probe x'), /usage: probe/);
  assert.equal(service.hasDocument, false);
  const off = await editor({}, () => {});
  assert.throws(() => off.run('probe'), /unknown command: probe/);
});

class PairHandler implements AttributeHandler {
  constructor(readonly name: string) {}
  handles(view: ReadonlyShapeView, attr: string) {
    assert(Object.isFrozen(view) && Object.isFrozen(view.children));
    return view.id === 'pair' && ['paint', 'fill'].includes(attr);
  }
  apply(context: AttributeContext, id: string, attr: string, value: string) {
    assert.equal(context.findShape('other'), undefined);
    context.findShape('a')!.setAttribute('fill', value);
    if (value === 'fail') throw new Error('partial');
    context.findShape('b')!.setAttribute('fill', value);
    return { summary: `${id} ${attr} applied` };
  }
}

test('candidate handler overrides an existing attribute and accepts new attributes as one Undo unit', async () => {
  const { run, service } = await editor({ attributes: ['pair'] }, c => c.registerAttribute(new PairHandler('pair')));
  for (const line of ['init', 'create g pair', 'create g other', 'create g a in pair', 'create g b in pair']) run(line);
  const before = service.getTreeView();
  assert.equal(run('set pair paint red'), 'pair paint applied');
  const after = service.getTreeView();
  for (const id of ['a', 'b']) assert.equal(service.getShapeView(id).attributes.fill, 'red');
  run('undo');
  assert.deepEqual(service.getTreeView(), before);
  const history = service.getHistoryStatus();
  assert.throws(() => run('set pair fill fail'), /partial/);
  assert.deepEqual(service.getHistoryStatus(), history);
  assert.deepEqual(service.getTreeView(), before);
  run('redo');
  assert.deepEqual(service.getTreeView(), after);
  assert.equal(run('set pair fill blue'), 'pair fill applied');
  assert.equal(service.getShapeView('pair').attributes.fill, undefined);
  assert.throws(() => run('set other paint red'), /unknown attribute: paint/);
  assert.equal(run('set other stroke-width .5'), 'g#other updated: stroke-width=0.5');
});

test('multiple matching handlers reject before mutation', async () => {
  const { run, service } = await editor({ attributes: ['one', 'two'] }, c => {
    c.registerAttribute(new PairHandler('one'));
    c.registerAttribute(new PairHandler('two'));
  });
  run('init'); run('create g pair');
  const before = service.getHistoryStatus();
  assert.throws(() => run('set pair fill blue'), /ambiguous attribute handler: pair\/fill/);
  assert.deepEqual(service.getHistoryStatus(), before);
});

test('plugin edit commits once, isolates retained references and preserves redo on failure', async () => {
  let retained: import('../src/extensions/index.js').Shape | undefined;
  const { run, service } = await editor({ commands: ['paint'] }, c => c.registerCommand({
    name: 'paint', syntax: 'paint <value>', minArgs: 1, maxArgs: 1, requiresDocument: true,
    execute(args, context) {
      const document = context.getDocument();
      assert.ok(Object.isFrozen(document) && Object.isFrozen(document.children[0]!.attributes));
      const color = args[0]!.value;
      return {
        execute(candidate) {
          retained = candidate.findById('target')!;
          retained.setAttribute('fill', color);
          if (color === 'fail') throw new Error('edit failed');
          return { summary: 'painted' };
        },
      };
    },
  }));
  assert.throws(() => run('paint red'), /no document/);
  run('init'); run('create g target');
  const before = service.getDocument();
  assert.equal(run('paint red'), 'painted');
  retained!.setAttribute('fill', 'blue');
  assert.equal(service.getShapeView('target').attributes.fill, 'red');
  run('undo');
  const history = service.getHistoryStatus();
  assert.throws(() => run('paint fail'), /edit failed/);
  assert.deepEqual(service.getDocument(), before);
  assert.deepEqual(service.getHistoryStatus(), history);
  run('redo');
  assert.equal(service.getShapeView('target').attributes.fill, 'red');
});
