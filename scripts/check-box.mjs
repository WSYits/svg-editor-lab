import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

// Run from the T5 checkout. Each build takes its own copy of the pre-box sources.
const base = '677a0d50c3e8ee7cf0ddc2d4121215894c1a0f6f';
const plugin = 'plugins/shape-box';
const input = readFileSync('doc/transcript/box.txt', 'utf8');
const example = readFileSync('requirements/phase1.md', 'utf8').split('**版本 B：用复合图形')[1].split('```')[1];
assert.equal(input, example.split('\n').filter(line => line.startsWith('svg> ')).map(line => line.slice(5)).join('\n') + '\n');
mkdirSync('dist', { recursive: true });
const root = mkdtempSync(resolve('dist/box-'));
const original = join(root, 'before');
const cwd = join(root, 'session');
const svg = join(cwd, 'flowchart-box.svg');
try {
  mkdirSync(original);
  mkdirSync(cwd);
  execFileSync('tar', ['-x', '-C', original], { input: execFileSync('git', [
    'archive', base, 'src', 'plugins', 'plugins.config.json', 'package.json', 'tsconfig.json',
  ]) });
  function build(mode, selection) {
    const target = join(root, mode);
    cpSync(original, target, { recursive: true });
    cpSync(plugin, join(target, plugin), { recursive: true });
    cpSync(selection, join(target, selection));
    const diff = spawnSync('git', ['diff', '--no-index', '--name-status', original, target], { encoding: 'utf8' });
    assert.equal(diff.status, 1, diff.stderr);
    const entries = diff.stdout.replaceAll(original + '/', '').replaceAll(target + '/', '').trim().split('\n');
    console.log(mode, entries);
    assert.deepEqual(entries.filter(row => !row.startsWith('A\t' + plugin + '/')), ['M\t' + selection]);
    assert(entries.includes('A\t' + plugin + '/package.json'));
    execFileSync('node_modules/.bin/tsc', ['-p', target], { stdio: 'inherit' });
    const args = [join(target, 'dist/src/main.js')];
    if (mode === 'B') args.push('--config', join(target, selection));
    const result = spawnSync(process.execPath, args, { cwd, input, timeout: 15000 });
    assert.equal(result.status, 0, result.stderr?.toString());
    assert.equal(result.stderr.length, 0);
    const saved = readFileSync(svg);
    rmSync(svg);
    return { stdout: result.stdout, saved };
  }
  const a = build('A', 'src/host/defaults.ts');
  const b = build('B', 'plugins.config.json');
  assert.deepEqual(a, b);
  const output = a.stdout.toString();
  assert.doesNotMatch(output, /error:/);
  assert.match(output, /box#n2 moved by \(0,100\)\nundo completed/);
  assert.match(output, /box#n2 fill propagated to n2-rect\nbox#n2 label updated: "处理数据 v2"\nundo completed/);
  assert.match(output, /saved to flowchart-box.svg \(8 elements\)/);
  const xml = a.saved.toString();
  assert.equal(xml.match(/data-kind="box"/g)?.length, 2);
  assert.match(xml, /<rect id="n2-rect" x="520" y="100" width="160" height="60" fill="#f5a623"/);
  assert.match(xml, /<text id="n2-label" x="540" y="135">处理数据<\/text>/);
  for (const [name, data] of Object.entries(a)) {
    console.log(name, data.length, 'bytes A=B, SHA-256', createHash('sha256').update(data).digest('hex'));
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
