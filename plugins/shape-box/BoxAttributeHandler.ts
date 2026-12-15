import type { AttributeContext, AttributeHandler, ReadonlyShapeView } from '../../src/extensions/index.js';

export class BoxAttributeHandler implements AttributeHandler {
  readonly name = 'box-attributes';

  handles(shape: ReadonlyShapeView, attribute: string): boolean {
    return shape.type === 'box' && (attribute === 'fill' || attribute === 'label');
  }

  apply(context: AttributeContext, id: string, attribute: string, value: string) {
    const target = context.findShape(id);
    if (target?.type !== 'box' || (attribute !== 'fill' && attribute !== 'label')) {
      throw new Error(`unsupported box attribute: ${id}/${attribute}`);
    }
    const fill = attribute === 'fill';
    const part = context.findShape(id + (fill ? '-rect' : '-label'));
    if (!part || part.type !== (fill ? 'rect' : 'text')) throw new Error(`invalid box structure: ${id}`);
    part.setAttribute(fill ? 'fill' : 'text', value);
    return { summary: fill ? `box#${id} fill propagated to ${part.id}` : `box#${id} label updated: ${JSON.stringify(value)}` };
  }
}
