import type { AttributeKind, Shape, ShapeCreationContext, ShapeCreationRequest, ShapeProvider,
  SvgElementView } from '../../src/extensions/index.js';
import { BoxShape } from './BoxShape.js';

export class BoxProvider implements ShapeProvider {
  readonly type = 'box';
  readonly displayType = 'g';

  describeCreation() {
    return { parameters: [
      ...['x', 'y', 'w', 'h'].map(name => ({ name, kind: 'number' as const, optional: false })),
      { name: 'label', kind: 'string' as const, optional: false },
    ] };
  }

  editableKind(name: string): AttributeKind | undefined {
    if (name === 'stroke-width') return 'number';
    if (name === 'fill' || name === 'stroke') return 'string';
    return undefined;
  }

  create({ id, attributes }: ShapeCreationRequest, context: ShapeCreationContext) {
    const { x, y, w, h, label } = attributes;
    if (typeof x !== 'number' || typeof y !== 'number' || typeof w !== 'number' ||
        typeof h !== 'number' || typeof label !== 'string') throw new Error('invalid box parameters');
    const rect = context.create({ type: 'rect', id: id + '-rect',
      attributes: { x, y, width: w, height: h, fill: '#4a90d9' } }).shape;
    const text = context.create({ type: 'text', id: id + '-label',
      attributes: { x: x + w / 8, y: y + h / 2 + 5, text: label } }).shape;
    return { shape: new BoxShape(id, [rect, text]),
      summary: `box#${id} created (g#${id} + rect#${rect.id} + text#${text.id})` };
  }

  describeSvg() {
    return { tag: 'g', priority: 'extension', content: 'container', numericAttributes: [] } as const;
  }

  matchesSvg(element: SvgElementView): boolean {
    return element.tag === 'g' && element.preserved['data-kind'] === 'box';
  }

  fromSvg(element: SvgElementView, children: readonly Shape[]): BoxShape {
    const box = new BoxShape(element.id, children);
    for (const [name, value] of Object.entries(element.attributes)) box.setAttribute(name, value);
    return box;
  }

  toSvg(shape: Shape) {
    const { id: _, ...styles } = shape.getAttributes();
    return { tag: 'g', attributes: { ...styles, 'data-kind': 'box' } };
  }
}
