import assert from 'node:assert/strict';
import test from 'node:test';
import { ContainerShape, type Shape, type ShapeCreationContext, type ShapeCreationRequest,
  type ShapeProvider, type SvgElementView } from '../src/extensions/index.js';
import { EditorService } from '../src/application/EditorService.js';
import { CommandDispatcher } from '../src/cli/CommandDispatcher.js';
import { SvgCodec } from '../src/svg/SvgCodec.js';
import { defaults } from '../src/host/defaults.js';
import { PluginManifest } from '../src/host/PluginManifest.js';
import { builtins } from './defaults.js';

// A test-only container owns an empty anchor, with no production plugin dependencies.
class Anchored extends ContainerShape {
  get type() { return 'anchored'; }
  constructor(id: string, children: readonly Shape[]) {
    super(id, children, nodes => {
      if (nodes[0]?.id !== id + '-anchor') throw new Error('missing anchor');
    });
  }
  override canUngroup() { return false; }
  clone() {
    const copy = new Anchored(this.id, this.children.map(child => child.clone()));
    this.copyCommonStateTo(copy);
    return copy;
  }
}

class AnchorProvider implements ShapeProvider {
  readonly type = 'anchored';
  readonly displayType = 'g';
  describeCreation() { return { parameters: [] }; }
  editableKind() { return undefined; }
  describeSvg() { return { tag: 'g', priority: 'extension', numericAttributes: [], content: 'container' } as const; }
  create({ id }: ShapeCreationRequest, context: ShapeCreationContext) {
    const child = context.create({ type: 'g', id: id + '-anchor', attributes: {} }).shape;
    return { shape: new Anchored(id, [child]), summary: 'anchor attached' };
  }
  matchesSvg(element: SvgElementView) { return element.preserved['data-probe'] === 'yes'; }
  fromSvg(element: SvgElementView, children: readonly Shape[]) { return new Anchored(element.id, children); }
  toSvg() { return { tag: 'g', attributes: { 'data-probe': 'yes' } }; }
}

async function fixture() {
  const host = await defaults(message => assert.fail(message));
  host.activate('fixture', { default: { activate(c: import('../src/extensions/index.js').PluginContext) {
    c.registerShape(new AnchorProvider());
  } } }, new PluginManifest({ name: 'fixture', contributes: { shapes: ['anchored'] } }));
  const codec = new SvgCodec(host.registry.all('shapes'));
  const service = new EditorService(host.registry, undefined, undefined, undefined, codec);
  const cli = new CommandDispatcher(service);
  cli.dispatch('init');
  return { service, codec, run: (line: string) => cli.dispatch(line) };
}

test('provider drives help and creation, with complete subtree checks and constraint-safe grouping', async () => {
  const { service, run } = await fixture();
  assert.match(run('help'), /create anchored <id>/);
  run('create g n-anchor');
  assert.throws(() => run('create anchored n'), /id already exists: n-anchor/);
  assert.equal(service.getDocumentSnapshot()!.findById('n'), undefined);
  run('delete n-anchor');
  assert.equal(run('create anchored n'), 'anchor attached');
  run('create anchored sub in n');
  run('create g other');
  const history = service.getHistoryStatus();
  for (const cmd of ['delete n-anchor', 'group x n-anchor other', 'addto other n-anchor', 'front n-anchor', 'back sub']) {
    assert.throws(() => run(cmd), /missing anchor/);
  }
  assert.throws(() => run('ungroup n'), /cannot ungroup composite shape: n/);
  assert.deepEqual(service.getHistoryStatus(), history);
  const doc = service.getDocumentSnapshot()!;
  const anchor = doc.findById('n-anchor');
  assert.throws(() => doc.addTo('other', 'n-anchor'), /missing anchor/);
  assert.equal(doc.parentOf('n-anchor'), doc.findById('n'));
  assert.equal(doc.findById('n-anchor'), anchor);
  run('group parent n other'); run('undo'); run('redo');
  assert(service.getDocumentSnapshot()!.findById('sub') instanceof Anchored);
});

test('SVG builds children first, preserves markers on fallback and rejects malformed or ambiguous extensions', async () => {
  const { service, run, codec } = await fixture();
  run('create anchored parent'); run('create anchored child in parent');
  const xml = codec.encode(service.getDocumentSnapshot()!);
  const fallback = new SvgCodec(builtins.all('shapes'));
  const plain = fallback.decode(xml).document;
  assert.equal(plain.findById('child')!.type, 'g');
  assert.equal(plain.findById('child')!.getPreservedAttributes()['data-probe'], 'yes');
  const restored = codec.decode(fallback.encode(plain.clone())).document;
  assert(restored.findById('parent') instanceof Anchored);
  assert(restored.findById('child') instanceof Anchored);
  assert.throws(() => codec.decode(xml.replace('parent-anchor', 'bad')), /missing anchor/);
  assert.throws(() => codec.decode(xml.replace('parent-anchor', 'child')), /id already exists/);
  const ambiguous = new SvgCodec([...builtins.all('shapes'), new AnchorProvider(), new AnchorProvider()]);
  assert.throws(() => ambiguous.decode(xml), /ambiguous SVG provider/);
});

test('a conflicting base provider fails during registration before codec construction', async () => {
  const errors: string[] = [];
  const host = await defaults(message => errors.push(message));
  const before = host.registry;
  const provider = Object.assign(new AnchorProvider(), {
    describeSvg: () => ({ tag: 'g', priority: 'base', content: 'container', numericAttributes: [] } as const),
  });
  host.activate('fixture', { default: { activate(c: import('../src/extensions/index.js').PluginContext) {
    c.registerShape(provider);
  } } }, new PluginManifest({ name: 'fixture', contributes: { shapes: ['anchored'] } }));
  assert.match(errors.join(''), /incompatible SVG description/);
  assert.equal(host.registry, before);
  assert.doesNotThrow(() => new EditorService(host.registry));
});

test('snapshot rejects a nested plugin clone that silently downgrades the domain type', async () => {
  const { service, run } = await fixture();
  run('create g parent');
  run('create anchored n in parent');
  const doc = service.getDocumentSnapshot()!;
  const node = doc.findById('n')!;
  node.clone = () => builtins.get('shapes', 'g')!.create({ type: 'g', id: 'n', attributes: {} },
    { create: () => assert.fail() }).shape;
  assert.throws(() => doc.clone(), /invalid shape clone: n/);
});

test('SVG recognition rejects non-boolean plugin matches instead of capturing ordinary groups', () => {
  const provider = new AnchorProvider();
  Object.assign(provider, { matchesSvg: () => 'false' });
  const codec = new SvgCodec([...builtins.all('shapes'), provider]);
  assert.throws(() => codec.decode('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><g id="n"><g id="n-anchor"/></g></svg>'),
    /invalid SVG match/);
});

test('plugin clone dropping metadata or styles cannot publish a lossy edit', async () => {
  const { run, service } = await fixture();
  run('create anchored n');
  const before = service.getDocument();
  const history = service.getHistoryStatus();
  for (const metadata of [true, false]) {
    assert.throws(() => service.execute({ execute(candidate) {
      const node = candidate.findById('n')!;
      if (metadata) node.setPreservedAttributes({ 'data-safe': 'keep' });
      else node.setAttribute('fill', 'red');
      node.clone = () => new Anchored(node.id, node.children.map(child => child.clone()));
      return { summary: 'changed' };
    } }), /invalid shape clone: n/);
    assert.deepEqual(service.getDocument(), before);
    assert.deepEqual(service.getHistoryStatus(), history);
  }
});
