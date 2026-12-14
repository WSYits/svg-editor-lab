import type { AttributeKind, AttributeValue, CreationDescription, CreationParameter, Shape, ShapeCreationRequest,
  ShapeProvider, SvgElementView, SvgShapeDescription } from '../../src/extensions/index.js';

export type Construct = (id: string, attributes: Readonly<Record<string, AttributeValue>>, children: readonly Shape[]) => Shape;

export class BuiltinProvider implements ShapeProvider {
  readonly #creation: CreationDescription;
  readonly #svg: SvgShapeDescription;

  constructor(readonly type: string, fields: string[], style: string | undefined,
    private readonly construct: Construct, readonly defaultGroup: boolean) {
    const parameters: CreationParameter[] = fields.map(name =>
      Object.freeze({ name, kind: name === 'text' ? 'string' : 'number', optional: false }));
    if (style) parameters.push(Object.freeze({ name: style, kind: 'string', optional: true }));
    this.#creation = Object.freeze({ parameters: Object.freeze(parameters) });
    this.#svg = Object.freeze({ tag: type, priority: 'base',
      content: defaultGroup ? 'container' : fields.includes('text') ? 'text' : 'empty',
      numericAttributes: Object.freeze(fields.filter(name => name !== 'text')) });
  }

  get displayType(): string { return this.type; }
  describeCreation() { return this.#creation; }
  describeSvg() { return this.#svg; }

  editableKind(name: string): AttributeKind | undefined {
    if (name === 'stroke-width' || this.#svg.numericAttributes.includes(name)) return 'number';
    if (name === 'fill' || name === 'stroke' || (name === 'text' && this.#svg.content === 'text')) return 'string';
    return undefined;
  }

  create(request: ShapeCreationRequest) { return { shape: this.#build(request.id, request.attributes, []) }; }
  matchesSvg(element: SvgElementView) { return element.tag === this.type; }

  fromSvg(element: SvgElementView, children: readonly Shape[]) {
    const attributes = { ...element.attributes };
    if (element.text !== undefined) attributes.text = element.text;
    return this.#build(element.id, attributes, children);
  }

  #build(id: string, attributes: Readonly<Record<string, AttributeValue>>, children: readonly Shape[]) {
    const shape = this.construct(id, attributes, children);
    for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value);
    return shape;
  }

  toSvg(shape: Shape) {
    const { id: _, text, ...attributes } = shape.getAttributes();
    return { tag: this.type, attributes, ...(typeof text === 'string' ? { text } : {}) };
  }
}
