import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { BoxTypeLabel } from '../plugins/tree-box-label/BoxTypeLabel.js';
import { assemble } from '../src/host/defaults.js';
import { EditorService } from '../src/application/EditorService.js';
import { CommandDispatcher } from '../src/cli/CommandDispatcher.js';

test('standalone box label ignores canvas and marker metadata on a downgraded group', () => {
  const label = new BoxTypeLabel();
  const group = { type: 'g', displayType: 'g', id: 'n', parentId: undefined, isContainer: true,
    attributes: {}, preserved: { 'data-kind': 'box' }, children: [] };
  assert.equal(label.decorate(group), undefined);
  assert.equal(label.decorate({ width: 1, height: 1, children: [], preserved: {} }), undefined);
  assert.equal(label.decorate({ ...group, type: 'box', preserved: {} }), '(box)');
});

test('label selection and registration order affect only tree, including nested box edits and fallback', async t => {
  const root = mkdtempSync(join(tmpdir(), 'svg-labels-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const config = join(root, 'plugins.json');
  let xml = '';
  async function session(names: string[], box = true) {
    const plugins = [
      { module: resolve('plugins/shape-box'), enabled: box },
      ...names.map(name => ({ module: resolve('plugins/tree-' + name) })),
    ];
    writeFileSync(config, JSON.stringify({ plugins }));
    const { registry } = await assemble(['--config', config]);
    const service = new EditorService(registry, undefined, undefined, {
      read: () => xml, write(_, source) { xml = source; },
    });
    const cli = new CommandDispatcher(service);
    return (line: string) => cli.dispatch(line);
  }
  for (const [names, suffix] of [
    [[], ''], [['box-label'], ' (box)'], [['star'], ' *'],
    [['box-label', 'star'], ' (box) *'], [['star', 'box-label'], ' * (box)'],
  ] as const) {
    const run = await session([...names]);
    run('init'); run('create box n 0 0 8 4 "outer"'); run('create box m 0 0 8 4 "inner" in n');
    const headline = () => run('tree n').split('\n')[0];
    assert.equal(headline(), 'g#n' + suffix);
    assert.equal(run('show n'), 'g#n  parent=svg');
    run('save doc');
    const clean = run('tree');
    assert.equal(headline(), 'g#n' + suffix.replace(' *', ''));
    run('set m label changed');
    assert.equal(headline(), 'g#n' + suffix);
    assert.equal(run('tree m').split('\n')[0], 'g#m' + suffix);
    const changed = run('tree');
    const star = suffix.includes('*') ? ' *' : '';
    assert.equal(changed.split('\n')[0], 'svg (800x600)' + star);
    assert.equal(run('tree m-label'), 'text#m-label x=1 y=7 text="changed"' + star);
    assert.equal(changed.split('\n').filter(line => line.includes('*')).length, star ? 4 : 0);
    assert.match(changed, /rect#m-rect .*fill=#4a90d9$/m);
    run('undo'); assert.equal(run('tree'), clean);
    run('redo'); assert.equal(run('tree'), changed);
  }
  const fallback = await session(['box-label', 'star'], false);
  fallback('read doc');
  assert.match(fallback('tree'), /g#n/);
  assert.doesNotMatch(fallback('tree'), /\(box\)|\*/);
});
