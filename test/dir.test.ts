import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test, { type TestContext } from 'node:test';
import { DirCommand } from '../plugins/command-dir/DirCommand.js';
import type { DirectoryEntry } from '../plugins/command-dir/DirectoryReader.js';
import { NodeDirectoryAdapter } from '../plugins/command-dir/NodeDirectoryAdapter.js';
import { EditorService } from '../src/application/EditorService.js';
import { CommandDispatcher } from '../src/cli/CommandDispatcher.js';
import { Repl } from '../src/cli/Repl.js';
import type { PluginContext } from '../src/extensions/index.js';
import { defaults } from '../src/host/defaults.js';
import { PluginManifest } from '../src/host/PluginManifest.js';

function temporary(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'svg dir-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test('dir sorts each group by code unit, includes hidden entries and reads cwd at execution', () => {
  const entries: readonly DirectoryEntry[] = Object.freeze([
    { name: 'z', kind: 'file' }, { name: 'a', kind: 'directory' }, { name: '..', kind: 'directory' },
    { name: 'Z', kind: 'file' }, { name: '.hidden', kind: 'file' }, { name: '.', kind: 'directory' },
    { name: 'b', kind: 'other' }, { name: '.cfg', kind: 'directory' }, { name: 'A', kind: 'other' },
  ] as const);
  let cwd = '/one';
  const command = new DirCommand({ list(path) {
    if (path === '/bad') throw new Error('private detail');
    if (path === '/empty') return [];
    return path === '/one' ? entries : [...entries].reverse();
  } }, () => cwd);
  const expected = { kind: 'lines', value: [
    '[DIR]  .cfg', '[DIR]  a', '[FILE]  .hidden', '[FILE]  Z', '[FILE]  z', '[OTHER]  A', '[OTHER]  b',
  ] };
  assert.deepEqual(command.execute(), expected);
  cwd = '/two'; assert.deepEqual(command.execute(), expected);
  cwd = '/empty'; assert.deepEqual(command.execute(), { kind: 'lines', value: ['(empty directory)'] });
  cwd = '/bad'; assert.throws(() => command.execute(), { message: 'cannot read directory: /bad' });
});

test('real adapter handles empty and missing directories and REPL continues without changing editor state', async t => {
  const root = temporary(t);
  const missing = join(root, 'missing');
  let path = root;
  const host = await defaults(message => assert.fail(message));
  host.activate('fixture', { default: { activate(c: PluginContext) {
    c.registerCommand(new DirCommand(new NodeDirectoryAdapter(), () => path));
  } } }, new PluginManifest({ name: 'fixture', contributes: { commands: ['dir'] } }));
  const service = new EditorService(host.registry, undefined, undefined, { read: () => assert.fail(), write() {} });
  const cli = new CommandDispatcher(service);
  const run = (line: string) => cli.dispatch(line);
  assert.equal(run('dir'), '(empty directory)');
  assert.equal(service.hasDocument, false);
  assert.throws(() => run('dir x'), /usage: dir/);
  const state = () => [service.getTreeView(), service.getHistoryStatus(), service.defaultSavePath, process.cwd()];
  for (const line of ['init', 'create g a', 'save kept.svg']) run(line);
  const saved = state();
  run('dir'); assert.deepEqual(state(), saved);
  run('set a fill red'); run('create g b'); run('undo');
  const before = state();
  assert(service.getHistoryStatus().canUndo && service.getHistoryStatus().canRedo);
  const output: string[] = [];
  const code = await new Repl(cli, {
    async *lines() {
      path = missing; yield 'dir';
      assert.deepEqual(state(), before);
      path = root; yield 'dir';
    },
    async write(text) { output.push(text); }, async writeError(message) { assert.fail(message); },
    async prompt() {}, async close() {},
  }).run();
  assert.equal(code, 0);
  assert.deepEqual(output.slice(1), [`error: cannot read directory: ${missing}\n`, '(empty directory)\n']);
  assert.deepEqual(state(), before);
  run('redo'); assert.equal(service.getShapeView('b').id, 'b');
});

function session(cwd: string, input: string, ...args: string[]) {
  const result = spawnSync(process.execPath, [resolve('dist/src/main.js'), ...args], { cwd, input, timeout: 10000 });
  assert.equal(result.status, 0, result.stderr?.toString());
  assert.equal(result.stderr.length, 0);
  return result.stdout;
}

test('A/B list the same fixed cwd before init and after read/save elsewhere, without following links', t => {
  const root = temporary(t);
  const cwd = join(root, 'fixed');
  mkdirSync(join(cwd, 'docs'), { recursive: true });
  mkdirSync(join(cwd, '.hidden'));
  writeFileSync(join(cwd, 'docs', 'nested'), '');
  writeFileSync(join(cwd, 'file.txt'), '');
  writeFileSync(join(cwd, '.env'), '');
  symlinkSync('docs', join(cwd, 'link'), 'dir');
  const input = 'help\ndir\ninit\ncreate g a\nsave ../outside.svg\nread ../outside.svg\nstats\ndir\n';
  const a = session(cwd, input);
  rmSync(join(root, 'outside.svg'));
  const b = session(cwd, input, '--config', resolve('plugins.config.json'));
  assert.deepEqual(a, b);
  const text = a.toString();
  assert.doesNotMatch(text, /error:/);
  assert.equal(text.match(/^dir$/gm)?.length, 1);
  assert.match(text, /^\(total 0, containers 1\)$/m);
  const list = ['[DIR]  .hidden', '[DIR]  docs', '[FILE]  .env', '[FILE]  file.txt', '[OTHER]  link'];
  assert.deepEqual(text.split('\n').filter(line => line.startsWith('[')), [...list, ...list]);
});

test('dir and stats can each be disabled independently in configuration and help', t => {
  const root = temporary(t);
  const cwd = join(root, 'empty');
  mkdirSync(cwd);
  const config = join(root, 'plugins.json');
  for (const name of ['stats', 'dir']) {
    const plugins = ['stats', 'dir'].map(id => ({ module: resolve('plugins/command-' + id), enabled: name === id }));
    writeFileSync(config, JSON.stringify({ plugins }));
    const text = session(cwd, 'help\ninit\ndir\nstats\n', '--config', config).toString();
    assert.deepEqual(text.match(/^(dir|stats)$/gm), [name]);
    assert.deepEqual(text.match(/^error: .*$/gm), ['error: unknown command: ' + (name === 'dir' ? 'stats' : 'dir')]);
    assert.ok(text.includes(name === 'dir' ? '(empty directory)' : '(total 0, containers 0)'));
  }
});
