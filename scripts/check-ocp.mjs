import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
const base = '740c67a880544c78f6cd9d55ddaf0363192c98b2';
const end = 'e0fadedbe7d4f1be812ce979ddfd9a7a6bd0196d';
const selection = 'src/host/defaults.ts';
const config = 'plugins.config.json';
const stages = new Map([
  ['de165e0', ['command-stats']],
  ['677a0d5', ['command-dir']],
  ['577e9a7', ['shape-box']],
  ['e0faded', ['tree-box-label', 'tree-star']],
]);
const input = readFileSync('doc/transcript/commands.txt', 'utf8');
const box = readFileSync('doc/transcript/box.txt', 'utf8');
mkdirSync('dist', { recursive: true });
const root = mkdtempSync(resolve('dist/ocp-'));
const cwd = join(root, 'fixed');
const extract = (target, rev, ...paths) => execFileSync('tar', ['-x', '-C', target], {
  input: execFileSync('git', ['archive', rev, ...paths]),
});

function replay(commit, packages, mode, commands) {
  const target = mkdtempSync(join(root, mode));
  extract(target, commit + '^', 'src', 'plugins', config, 'tsconfig.json', 'package.json');
  extract(target, commit, ...packages, mode === 'A' ? selection : config);
  execFileSync('node_modules/.bin/tsc', ['-p', target], { stdio: ['ignore', 2, 2] });
  const args = [join(target, 'dist/src/main.js')];
  if (mode === 'B') args.push('--config', join(target, config));
  const run = spawnSync(process.execPath, args, { cwd, input: commands, timeout: 15000 });
  assert.equal(run.status, 0, run.stderr?.toString());
  assert.equal(run.stderr.length, 0);
  const output = run.stdout.toString();
  assert.doesNotMatch(output, /error:/);
  if (commands === box) {
    assert.match(output, /saved to flowchart-box.svg \(8 elements\)/);
    const path = join(cwd, 'flowchart-box.svg');
    const svg = readFileSync(path);
    rmSync(path);
    return { stdout: run.stdout, svg };
  }
  assert.match(output, /rect: 1  text: 1  \(total 2, containers 1\)/);
  if (commands.includes('dir\n')) {
    assert.equal(output.split('[DIR]  docs\n[FILE]  .env\n[FILE]  demo.svg\n').length, 3);
  }
  return { stdout: run.stdout };
}

try {
  mkdirSync(join(cwd, 'docs'), { recursive: true });
  for (const file of ['.env', 'demo.svg']) writeFileSync(join(cwd, file), '');
  git('merge-base', '--is-ancestor', base, end);
  console.log('# CLI 插件接入历史核验\n');
  console.log(`范围 ${base} → ${end}。由 node scripts/check-ocp.mjs 生成。`);
  console.log('每节先列实际父子提交的 git diff --name-status，再列临时导出的独立构建结果。');
  console.log('A 从父版本加入新包和组合根，B 从父版本加入新包和配置。重放不产生 Git 提交。');
  const seen = [];
  for (const commit of git('rev-list', '--reverse', base + '..' + end).split('\n')) {
    const prev = commit + '^';
    const id = commit.slice(0, 7);
    const packages = (stages.get(id) ?? []).map(name => 'plugins/' + name);
    console.log('\n## ' + git('show', '-s', '--format=%h %s', commit) + '\n');
    console.log('    ' + git('diff', '--name-status', prev, commit).replaceAll('\n', '\n    ') + '\n');
    if (!packages.length) {
      git('diff', '--exit-code', prev, commit, '--', 'src', 'plugins', config);
      continue;
    }
    seen.push(id);
    for (const path of ['src', 'plugins', 'src/cli/Presenter.ts', 'src/host/PluginLoader.ts', selection, config]) {
      for (const ref of [prev, commit]) git('cat-file', '-e', ref + ':' + path);
    }
    for (const pkg of packages) {
      assert.equal(git('ls-tree', prev, '--', pkg), '');
      for (const file of ['index.ts', 'package.json']) git('cat-file', '-e', commit + ':' + pkg + '/' + file);
    }
    const exclusions = packages.map(pkg => ':(exclude)' + pkg + '/**');
    const existing = git('diff', '--name-only', prev, commit, '--', 'src', 'plugins', ...exclusions);
    assert.equal(existing, selection);
    git('diff', '--exit-code', prev, commit, '--', 'src', 'plugins', ...exclusions, ':(exclude)' + selection);
    assert.equal(git('diff', '--name-only', prev, commit, '--', config), config);
    console.log('实际提交同时修改组合根与配置。核实新增路径并排除新包、组合根后，src 与 plugins 差异为空。');
    const commands = id === 'de165e0' ? input.replace(/^dir\n/gm, '') : input;
    for (const session of packages.includes('plugins/shape-box') || packages.includes('plugins/tree-star') ? [commands, box] : [commands]) {
      const a = replay(commit, packages, 'A', session);
      const b = replay(commit, packages, 'B', session);
      assert.deepEqual(a, b);
      for (const [name, bytes] of Object.entries(a)) {
        console.log(`- ${session === box ? 'box' : id === 'de165e0' ? 'stats' : 'stats + dir'} / ${name}，A=B，${bytes.length} 字节，SHA-256 \`${createHash('sha256').update(bytes).digest('hex')}\``);
      }
    }
  }
  assert.deepEqual(seen, [...stages.keys()]);
} finally {
  rmSync(root, { recursive: true, force: true });
}
