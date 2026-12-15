import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { StatsCommand } from '../plugins/command-stats/StatsCommand.js';
import { EditorService } from '../src/application/EditorService.js';
import { CommandDispatcher } from '../src/cli/CommandDispatcher.js';
import type { ReadonlyShapeView } from '../src/extensions/index.js';
import { assemble } from '../src/host/defaults.js';

test('stats uses actual leaf types and container capability even for unfamiliar or empty containers', () => {
  function node(type: string, id: string, children?: readonly ReadonlyShapeView[]): ReadonlyShapeView {
    return { type, id, displayType: 'other', parentId: undefined, attributes: {}, preserved: {},
      isContainer: children !== undefined, children: children ?? [] };
  }
  const children = [node('custom', 'a', [node('symbol', 's')]), node('custom', 'b', []), node('path', 'p')];
  const context = { getDocument: () => ({ width: 1, height: 1, preserved: {}, children }) };
  assert.deepEqual(new StatsCommand().execute([], context),
    { kind: 'lines', value: ['symbol: 1  path: 1  (total 2, containers 2)'] });
});

test('stats follows current DFS order across reordering and keeps document, save baseline and history intact', async () => {
  const service = new EditorService((await assemble([])).registry, undefined, undefined, {
    read: () => assert.fail(), write() {},
  });
  const cli = new CommandDispatcher(service);
  const run = (line: string) => cli.dispatch(line);
  function check(expected: string) {
    const state = () => [service.getTreeView(), service.getHistoryStatus(), service.defaultSavePath];
    const before = state();
    assert.equal(run('stats'), expected);
    assert.deepEqual(state(), before);
  }
  assert.throws(() => run('stats'), /no document/);
  run('init');
  assert.throws(() => run('stats extra'), /usage: stats/);
  check('(total 0, containers 0)');
  run('create g outer'); run('create g inner in outer');
  check('(total 0, containers 2)');
  run('create circle c 1 2 3');
  run('create text t 1 2 "nested" in inner');
  run('create rect r 1 2 3 4 in outer');
  run('create text t2 1 2 "again"');
  run('save kept.svg');
  const first = 'text: 2  rect: 1  circle: 1  (total 4, containers 2)';
  const reordered = 'circle: 1  text: 2  rect: 1  (total 4, containers 2)';
  check(first);
  run('back c'); check(reordered);
  run('undo'); check(first);
  run('redo'); check(reordered);
});

test('real CLI lists stats exactly once, matches A/B bytes and hides disabled commands', () => {
  const input = 'help\ninit\nstats\ncreate g root\ncreate rect r 0 0 1 2 in root\nstats\n';
  function cli(...args: string[]) {
    const result = spawnSync(process.execPath, ['dist/src/main.js', ...args], { input, timeout: 10000 });
    assert.equal(result.status, 0, result.stderr?.toString());
    assert.equal(result.stderr.length, 0);
    return result.stdout;
  }
  const on = cli();
  assert.deepEqual(cli('--config', 'plugins.config.json'), on);
  assert.equal(on.toString().match(/^stats$/gm)?.length, 1);
  assert.match(on.toString(), /^\(total 0, containers 0\)$/m);
  assert.match(on.toString(), /^rect: 1  \(total 1, containers 1\)$/m);
  const off = cli('--builtins');
  assert.deepEqual(cli('--config', 'test/fixtures/plugins-disabled.json'), off);
  assert.doesNotMatch(off.toString(), /^stats$/m);
  assert.equal(off.toString().match(/^error: unknown command: stats$/gm)?.length, 2);
});
