import { EditRequests } from '../src/application/EditRequests.js';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import test, { type TestContext } from 'node:test';
import { PluginHost } from '../src/host/PluginHost.js';
import { PluginLoader } from '../src/host/PluginLoader.js';

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'plugin test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const config = join(root, 'plugins.config.json');
  const errors: string[] = [];
  const host = new PluginHost(message => errors.push(message));
  const loader = new PluginLoader(host, config);
  const probe = relative(root, resolve('plugins/test-probe'));
  function configure(plugins: unknown[]) {
    writeFileSync(config, JSON.stringify({ plugins }));
    return loader.loadConfig();
  }
  function make(name: string, source: string, contributes: unknown = {}, installed = false) {
    const directory = join(root, installed ? 'node_modules' : '.', name);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'package.json'), JSON.stringify({
      type: 'module', name, contributes, main: './entry.js', exports: { import: './entry.js' },
    }));
    writeFileSync(join(directory, 'entry.js'), source);
    return { module: installed ? name : './' + name };
  }
  return { config, errors, host, loader, configure, make, probe };
}

test('A/B use the same built ESM package, real manifest and options with fresh command state', async t => {
  const { host, loader, probe, config, configure, errors } = fixture(t);
  const other = new PluginHost(error => errors.push(error));
  const entry = { module: probe, options: 'hello' };
  await loader.loadCode([{ ...entry, load: () => import('../plugins/test-probe/index.js') }]);
  writeFileSync(config, JSON.stringify({ plugins: [{ module: './missing', enabled: false }, entry] }));
  await new PluginLoader(other, config).loadConfig();
  assert.deepEqual(errors, []);
  const first = host.registry.get('commands', 'probe')!;
  const second = other.registry.get('commands', 'probe')!;
  assert.notEqual(first, second);
  const context = {
  edits: new EditRequests(),
  getTreeView: (): never => assert.fail(), getCanvasSize: (): never => assert.fail(),
    getDocument: (): never => assert.fail(), getShapeView: (): never => assert.fail(),
    getHelpSyntaxes: () => [], getCreationTypes: () => [], getCreationDescription: (): never => assert.fail(),
  };
  assert.deepEqual(first.execute([], context), { kind: 'lines', value: ['hello', '1'] });
  assert.deepEqual(second.execute([], context), { kind: 'lines', value: ['hello', '1'] });
  await configure([entry]);
  assert.deepEqual(errors, ['error: duplicate registration: commands/probe']);
});

test('invalid config is rejected as a whole before evaluating any entry, preserving defaults', async t => {
  const { config, loader, host, errors, configure, probe } = fixture(t);
  await configure([{ module: probe, options: 'default' }]);
  const before = host.registry;
  for (const input of ['{', 'null', '{}', '{"plugins":{}}', '{"plugins":[{"module":"./missing"},{"module":"x","enabled":0}]}']) {
    writeFileSync(config, input);
    await loader.loadConfig();
    assert.equal(host.registry, before);
    assert.equal(errors.pop(), 'error: invalid plugin config');
    assert.deepEqual(errors, []);
  }
});

const decorator = (name: string) =>
  `export default {activate(c){c.registerDecorator(new class {name='${name}';decorate(){return this.name}})}}`;

test('config handles load failures in order, rolls back all contributions and continues', async t => {
  const { make, probe, configure, errors, host } = fixture(t);
  await configure([
    make('first', decorator('first'), { decorators: ['first'] }),
    { module: './absent' },
    make('empty', 'export const value = 0'),
    make('wrong', decorator('lost'), { decorators: ['wrong'] }),
    { module: probe, options: 42 },
    make('duplicate', decorator('first'), { decorators: ['first'] }),
    make('dependency', "import './absent.js'"),
    make('evaluation', "throw new Error('broken')"),
    make('last', decorator('last'), { decorators: ['last'] }),
  ]);
  assert.deepEqual(errors.slice(0, 5), [
    'error: plugin not found: ./absent',
    'error: plugin has no default export: ./empty',
    'error: plugin manifest mismatch: wrong (declared: decorators/wrong, registered: decorators/lost)',
    'error: plugin failed to activate: test-probe (expected string)',
    'error: duplicate registration: decorators/first',
  ]);
  assert.match(errors[5]!, /^error: plugin failed to load: .\/dependency .*absent.js/);
  assert.equal(errors[6], 'error: plugin failed to load: ./evaluation (broken)');
  assert.equal(errors.length, 7);
  assert.deepEqual(host.registry.all('decorators').map(d => d.name), ['first', 'last']);
});

test('bare package lookup uses config directory and ESM import conditions, not cwd', async t => {
  const { make, configure, errors, host } = fixture(t);
  await configure([{ module: '@sample/missing' }, make('@sample/ok', decorator('ok'), { decorators: ['ok'] }, true)]);
  assert.deepEqual(errors, ['error: plugin not found: @sample/missing']);
  assert(host.registry.get('decorators', 'ok'));
});

test('code assembly validates the selected manifest, skips disabled imports and isolates evaluation failures', async t => {
  const { make, loader, errors, probe, host } = fixture(t);
  const load = () => import('../plugins/test-probe/index.js');
  let disabled = false;
  await loader.loadCode([
    { module: probe, enabled: false, load: () => { disabled = true; return load(); } },
    { module: probe, load: async () => { throw new Error('bad import'); } },
    { ...make('mismatch', '', { commands: ['different'] }), options: 'wrong', load },
    { module: probe, options: 'correct', load },
  ]);
  assert.equal(disabled, false);
  assert.deepEqual(errors, [
    'error: plugin failed to load: ' + probe + ' (bad import)',
    'error: plugin manifest mismatch: mismatch (declared: commands/different, registered: commands/probe)',
  ]);
  assert.equal(host.registry.all('commands').length, 1);
});

test('invalid manifest and default export do not prevent subsequent config entries', async t => {
  const { make, configure, errors, host } = fixture(t);
  await configure([
    make('invalid', "throw new Error('must not evaluate')", { commands: ['a', 'a'] }),
    make('bad-export', 'export default {}'),
    make('ok', decorator('ok'), { decorators: ['ok'] }),
  ]);
  assert.deepEqual(errors, [
    'error: plugin failed to load: ./invalid (invalid contributes.commands)',
    'error: plugin failed to load: ./bad-export (invalid default export)',
  ]);
  assert(host.registry.get('decorators', 'ok'));
});
