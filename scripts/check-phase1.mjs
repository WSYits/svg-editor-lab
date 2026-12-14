import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

// Run from the repository root after npm run build. Keep every output under dist.
const root = mkdtempSync('dist/phase1-');
try {
  const git = (...args) => execFileSync('git', args);
  execFileSync('tar', ['-x', '-C', root], {
    input: git('archive', 'final', 'src', 'package.json', 'tsconfig.json'),
  });
  execFileSync('node_modules/.bin/tsc', ['-p', root], { stdio: 'inherit' });
  const examples = readFileSync('requirements/phase1.md', 'utf8').split('## 6. 典型会话')[1]
    .split('$ npm run cli').slice(1, 3).map(section =>
      section.split(/\r?\n/).filter(line => line.startsWith('svg> ')).map(line => line.slice(5)));
  assert.deepEqual(examples.map(lines => lines.length), [19, 14]);
  examples.push(['help', 'tree', 'unknown', 'init', 'create ellipse e 1 2 3 4', 'create g p', 'create g q in p',
    'addto q e', 'show e', 'ungroup q', 'tree p', 'set e ry invalid', 'undo', 'move missing 1 2', 'redo',
    'front e', 'back e', 'canvas 300 200', 'undo', 'save history.svg', 'read history.svg', 'undo', 'tree']);
  const current = 'dist/src/main.js';
  for (const [i, lines] of examples.entries()) {
    const dir = join(root, String(i));
    mkdirSync(dir);
    const names = lines.filter(line => line.startsWith('save ')).map(line => line.slice(5));
    assert.equal(names.length, 1);
    assert.match(names[0], /^[\w-]+\.svg$/);
    const file = join(dir, names[0]);
    const input = lines.map(line => {
      if (/^(read|save) /.test(line)) {
        if (line === 'read other.svg') return 'read test/fixtures/svg/task-other.svg';
        assert.equal(line.slice(5), names[0]);
        return line.split(' ')[0] + ' ' + file;
      }
      return line;
    }).join('\n') + '\n';
    function session(args) {
      rmSync(file, { force: true });
      const stdout = execFileSync(process.execPath, args, { input, timeout: 15000 });
      return { stdout, svg: readFileSync(file) };
    }
    const expected = session([join(root, 'dist/src/main.js')]);
    assert.deepEqual(session([current, '--builtins']), expected);
    assert.deepEqual(session([current, '--config', 'test/fixtures/plugins-disabled.json']), expected);
    assert.deepEqual(session([current]), session([current, '--config', 'plugins.config.json']));
    console.log(`${lines.length} commands: final = A (off) = B (off), A (on) = B (on), ${expected.stdout.length} stdout bytes, ${expected.svg.length} SVG bytes`);
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
