import { RectShape } from './RectShape.js';
import { CircleShape } from './CircleShape.js';
import { EllipseShape } from './EllipseShape.js';
import { LineShape } from './LineShape.js';
import { TextShape } from './TextShape.js';
import { GroupShape } from './GroupShape.js';
import type { AttributeValue, Plugin } from '../../src/extensions/index.js';
import { BuiltinProvider, type Construct } from './BuiltinProvider.js';

function number(attributes: Readonly<Record<string, AttributeValue>>, key: string): number {
  const value = attributes[key];
  if (typeof value !== 'number') throw new Error(`${key} must be a finite number`);
  return value;
}

export default {
  activate(context) {
    const add = (type: string, fields: string[], style: string | undefined, construct: Construct, group = false) =>
      context.registerShape(new BuiltinProvider(type, fields, style, construct, group));
    add('rect', ['x', 'y', 'width', 'height'], 'fill',
      (id, a) => new RectShape(id, number(a, 'x'), number(a, 'y'), number(a, 'width'), number(a, 'height')));
    add('circle', ['cx', 'cy', 'r'], 'fill',
      (id, a) => new CircleShape(id, number(a, 'cx'), number(a, 'cy'), number(a, 'r')));
    add('ellipse', ['cx', 'cy', 'rx', 'ry'], 'fill',
      (id, a) => new EllipseShape(id, number(a, 'cx'), number(a, 'cy'), number(a, 'rx'), number(a, 'ry')));
    add('line', ['x1', 'y1', 'x2', 'y2'], 'stroke',
      (id, a) => new LineShape(id, number(a, 'x1'), number(a, 'y1'), number(a, 'x2'), number(a, 'y2')));
    add('text', ['x', 'y', 'text'], undefined,
      (id, a) => {
        if (typeof a.text !== 'string') throw new Error('text must be a string');
        return new TextShape(id, number(a, 'x'), number(a, 'y'), a.text);
      });
    add('g', [], undefined, (id, _, children) => new GroupShape(id, children), true);
  },
} satisfies Plugin;
