import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
const base = '740c67a880544c78f6cd9d55ddaf0363192c98b2';
const source = '0194e552c80e962ff7e807a16cc53691b93207fd';
const tips = ['0e3f4bb7f866dc7d814f52dd5bdfb68f9c49d656', 'd76e023d4039fa8c3b14cf394f44f9306c6a861f'];
const packages = ['command-stats', 'command-dir', 'shape-box', 'tree-box-label', 'tree-star'];
const selection = ['src/host/defaults.ts', 'plugins.config.json'];
const commits = tips.map(tip => git('rev-list', '--reverse', base + '..' + tip).split('\n'));
const transcript = readFileSync('doc/transcript/commands.txt', 'utf8');
const box = readFileSync('doc/transcript/box.txt', 'utf8');
const basic = readFileSync('requirements/phase1.md', 'utf8').split('## 6. 典型会话')[1]
  .split('$ npm run cli')[1].split(/\r?\n/).filter(line => line.startsWith('svg> ')).map(line => line.slice(5)).join('\n') + '\n';
assert.equal(basic.trimEnd().split('\n').length, 19);
const hash = data => createHash('sha256').update(data).digest('hex');

function verify(mode, i) {
  const commit = commits[mode][i];
  const parent = commits[mode][i - 1] ?? base;
  const pkg = 'plugins/' + packages[i];
  assert.equal(git('show', '-s', '--format=%P', commit), parent);
  for (const path of ['src', 'plugins', ...selection, 'src/cli/Presenter.ts', 'src/host/PluginLoader.ts']) {
    for (const ref of [parent, commit]) git('cat-file', '-e', ref + ':' + path);
  }
  assert.equal(git('ls-tree', parent, '--', pkg), '');
  git('cat-file', '-e', commit + ':' + pkg + '/package.json');
  git('diff', '--exit-code', source, commit, '--', pkg);
  const diff = git('diff', '--name-status', parent, commit).split('\n');
  const added = diff.filter(line => line.startsWith('A\t' + pkg + '/'));
  assert(added.length > 0);
  assert.deepEqual(diff.filter(line => !added.includes(line)), ['M\t' + selection[mode]]);
  const exclude = [':(exclude)' + pkg + '/**'];
  if (mode === 0) exclude.push(':(exclude)' + selection[0]);
  git('diff', '--exit-code', parent, commit, '--', 'src', 'plugins', ...exclude);
  return added.length;
}

mkdirSync('dist', { recursive: true });
const root = mkdtempSync(resolve('dist/demo-'));
const fixed = join(root, 'fixed');
const files = join(root, 'files');
function build(ref) {
  const target = join(root, ref);
  mkdirSync(target);
  // Only tracked sources from this exact commit. No overlay from the working tree.
  execFileSync('tar', ['-x', '-C', target], { input: execFileSync('git', ['archive', ref,
    'src', 'package.json', 'tsconfig.json', ...(ref === 'final' ? [] : ['plugins', selection[1]])]) });
  execFileSync('node_modules/.bin/tsc', ['-p', target], { stdio: ['ignore', 2, 2] });
  return [join(target, 'dist/src/main.js')];
}
function run(args, input, file) {
  const cwd = file ? files : fixed;
  const result = spawnSync(process.execPath, args, { cwd, input, timeout: 15000 });
  assert.equal(result.status, 0, result.stderr?.toString());
  assert.equal(result.stderr.length, 0);
  const stdout = result.stdout;
  if (input !== basic) assert.doesNotMatch(stdout.toString(), /error:/);
  if (!file) return { stdout };
  const path = join(cwd, file);
  const svg = readFileSync(path);
  rmSync(path);
  return { stdout, svg };
}

try {
  mkdirSync(join(fixed, 'docs'), { recursive: true });
  mkdirSync(files);
  copyFileSync('test/fixtures/svg/task-other.svg', join(files, 'other.svg'));
  for (const name of ['.env', 'demo.svg']) writeFileSync(join(fixed, name), '');
  for (const [mode, tip] of tips.entries()) {
    assert.equal(commits[mode].length, packages.length);
    git('diff', '--exit-code', source, tip, '--', 'plugins', selection[mode]);
    git('diff', '--exit-code', base, tip, '--', mode === 0 ? selection[1] : 'src');
  }
  const original = run(build('final'), basic, 'demo.svg');
  const rows = [];
  for (const [i, pkg] of packages.entries()) {
    const count = verify(0, i);
    assert.equal(verify(1, i), count);
    const a = commits[0][i], b = commits[1][i];
    git('diff', '--exit-code', a, b, '--', 'plugins');
    const left = build(a), right = [...build(b), '--config', join(root, b, selection[1])];
    const compare = (input, file) => {
      const result = run(left, input, file);
      assert.deepEqual(result, run(right, input, file));
      return result;
    };
    const commands = compare(i ? transcript : transcript.replace(/^dir\n/gm, ''));
    assert.match(commands.stdout.toString(), /rect: 1  text: 1  \(total 2, containers 1\)/);
    if (i) assert.equal(commands.stdout.toString().split('[DIR]  docs\n[FILE]  .env\n[FILE]  demo.svg\n').length, 3);
    const phase1 = compare(basic, 'demo.svg');
    assert.deepEqual(phase1.svg, original.svg);
    if (i < 4) assert.deepEqual(phase1, original);
    const flow = i >= 2 ? compare(box, 'flowchart-box.svg') : undefined;
    if (flow) {
      assert.equal(hash(flow.svg), '84d17b63868bf39327c9343f1dbf2782eb186b06df5e18d9842f8bacb2f78f06');
      assert.equal(flow.stdout.toString().match(/\(box\)/g)?.length ?? 0, i >= 3 ? 2 : 0);
      assert.equal(flow.stdout.toString().match(/ \*$/gm)?.length ?? 0, i === 4 ? 9 : 0);
    }
    rows.push(`|${pkg}|${count}|${a}|${b}|${phase1.stdout.length}|${commands.stdout.length}|${flow?.stdout.length ?? '—'}|`);
  }
  console.log('|新增包|新增文件数|A 提交|B 提交|基础|命令|box|');
  console.log('|---|---:|---|---|---:|---:|---:|');
  console.log(rows.join('\n'));
} finally {
  rmSync(root, { recursive: true, force: true });
}
