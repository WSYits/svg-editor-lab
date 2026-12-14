import assert from 'node:assert/strict';
import test from 'node:test';
import { Shape, type AttributeValue, type ShapeCreationRequest } from '../src/extensions/index.js';
import { BoxProvider } from '../plugins/shape-box/BoxProvider.js';
import { BoxAttributeHandler } from '../plugins/shape-box/BoxAttributeHandler.js';

class TestPart extends Shape {
  readonly type: string;
  private readonly fields: Record<string, AttributeValue>;
  constructor(request: ShapeCreationRequest) {
    super(request.id);
    this.type = request.type;
    this.fields = { ...request.attributes };
  }
  protected getOwnAttributes() { return this.fields; }
  protected setOwnAttribute(name: string, value: AttributeValue) { this.fields[name] = value; }
  move() { assert.fail(); }
  scale() { assert.fail(); }
  clone(): TestPart {
    const copy = new TestPart({ id: this.id, type: this.type, attributes: this.fields });
    this.copyCommonStateTo(copy);
    return copy;
  }
}

test('standalone box provider and handler use only public creation and candidate contexts', () => {
  const provider = new BoxProvider();
  const { shape } = provider.create({ type: 'box', id: 'n',
    attributes: { x: 120, y: 100, w: 160, h: 60, label: '开始' } },
    { create: request => ({ shape: new TestPart(request) }) });
  assert.deepEqual(shape.children.map(child => child.getAttributes()), [
    { id: 'n-rect', x: 120, y: 100, width: 160, height: 60, fill: '#4a90d9' },
    { id: 'n-label', x: 140, y: 135, text: '开始' },
  ]);
  const copy = shape.clone();
  const context = { findShape: (id: string) => [copy, ...copy.children].find(node => node.id === id) };
  const handler = new BoxAttributeHandler();
  handler.apply(context, 'n', 'fill', 'red');
  handler.apply(context, 'n', 'label', 'new');
  assert.equal(copy.children[0]!.getAttribute('fill'), 'red');
  assert.equal(copy.children[1]!.getAttribute('text'), 'new');
  assert.equal(shape.children[0]!.getAttribute('fill'), '#4a90d9');
  assert.equal(shape.children[1]!.getAttribute('text'), '开始');
  assert.deepEqual(provider.toSvg(copy), { tag: 'g', attributes: { 'data-kind': 'box' } });
});
