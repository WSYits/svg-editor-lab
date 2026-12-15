import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

// Replay the original T5 selection from Git even after additional plugins are enabled.
const t5 = '577e9a74e742a61d4bd230a5273d7b5bf26e651b';
const base = '677a0d50c3e8ee7cf0ddc2d4121215894c1a0f6f';
const plugin = 'plugins/shape-box';
const typeLabel = 'plugins/tree-box-label';
const star = 'plugins/tree-star';
const input = readFileSync('doc/transcript/box.txt', 'utf8');
const example = readFileSync('requirements/phase1.md', 'utf8').split('**版本 B：用复合图形')[1].split('```')[1];
assert.equal(input, example.split('\n').filter(line => line.startsWith('svg> ')).map(line => line.slice(5)).join('\n') + '\n');
mkdirSync('dist', { recursive: true });
const root = mkdtempSync(resolve('dist/box-'));
const before = join(root, 'before');
const cwd = join(root, 'session');
const svg = join(cwd, 'flowchart-box.svg');
try {
  mkdirSync(before);
  mkdirSync(cwd);
  function extract(ref, path, ...paths) {
    execFileSync('tar', ['-x', '-C', path], { input: execFileSync('git', ['archive', ref, ...paths]) });
  }
  const sources = ['src', 'plugins', 'plugins.config.json', 'package.json', 'tsconfig.json'];
  const framework = join(root, 't5');
  mkdirSync(framework);
  extract(base, before, ...sources);
  extract(t5, framework, ...sources);

  function build(mode, original, packages) {
    const selection = mode === 'A' ? 'src/host/defaults.ts' : 'plugins.config.json';
    const target = mkdtempSync(join(root, mode));
    cpSync(original, target, { recursive: true });
    if (original === before) {
      extract(t5, target, plugin, selection);
    } else {
      for (const pkg of packages) cpSync(pkg, join(target, pkg), { recursive: true });
      // Select only the requested labels, leaving the other assembly path at T5.
      const lines = readFileSync(selection, 'utf8').split('\n').filter(line =>
        ![typeLabel, star].some(pkg => !packages.includes(pkg) && line.includes(pkg)));
      writeFileSync(join(target, selection), lines.join('\n').replace(/,\n  \]/, '\n  ]'));
    }
    const diff = spawnSync('git', ['diff', '--no-index', '--name-status', original, target], { encoding: 'utf8' });
    assert.equal(diff.status, 1, diff.stderr);
    const entries = diff.stdout.replaceAll(original + '/', '').replaceAll(target + '/', '').trim().split('\n');
    console.log(mode, entries);
    const additions = row => packages.some(pkg => row.startsWith('A\t' + pkg + '/'));
    assert.deepEqual(entries.filter(row => !additions(row)), ['M\t' + selection]);
    for (const pkg of packages) assert(entries.includes('A\t' + pkg + '/package.json'));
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
  function compare(start, packages) {
    const result = build('A', start, packages);
    assert.deepEqual(result, build('B', start, packages));
    console.log(packages.join(' + '), 'A=B', result.stdout.length, 'stdout bytes');
    return result;
  }
  const a = compare(before, [plugin]);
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
  // Check every line against the validated T5 session, adding only the expected suffixes.
  for (const labels of [[typeLabel], [star], [typeLabel, star]]) {
    const result = compare(framework, labels);
    const expected = output.split('\n').map(line => {
      if (labels.includes(typeLabel) && /g#n[12]$/.test(line)) line += ' (box)';
      if (labels.includes(star) && /^(svg \(|[ │]*[└├]── )/u.test(line)) line += ' *';
      return line;
    }).join('\n');
    assert.equal(result.stdout.toString(), expected);
    assert.deepEqual(result.saved, a.saved);
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
