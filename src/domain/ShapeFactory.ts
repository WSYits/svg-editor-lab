import { synchronous } from '../extensions/synchronous.js';
import { Shape, type AttributeValue } from './Shape.js';
import { ContainerShape } from './ContainerShape.js';
import type { AttributeKind, ShapeCreationContext, ShapeCreationRequest, ShapeCreationResult,
  ShapeProvider } from '../extensions/ShapeProvider.js';

export type { AttributeKind, CreationDescription } from '../extensions/ShapeProvider.js';

export class ShapeFactory {
  readonly #providers: ReadonlyMap<string, ShapeProvider>;
  readonly context: ShapeCreationContext;

  constructor(providers: readonly ShapeProvider[]) {
    this.#providers = new Map(providers.map(provider => [provider.type, provider]));
    this.context = Object.freeze({ create: (request: ShapeCreationRequest) => this.build(request) });
  }

  getTypes(): readonly string[] { return Object.freeze([...this.#providers.keys()]); }

  provider(type: string): ShapeProvider {
    const provider = this.#providers.get(type);
    if (!provider) throw new Error(`unknown shape type: ${type} (is the plugin loaded?)`);
    return provider;
  }

  describe(type: string) { return synchronous(this.provider(type).describeCreation()); }

  attributeKind(type: string, attribute: string): AttributeKind {
    const kind = synchronous(this.provider(type).editableKind(attribute));
    if (kind !== 'number' && kind !== 'string') throw new Error(`unknown attribute: ${attribute}`);
    return kind;
  }

  create(type: string, id: string, attributes: Readonly<Record<string, AttributeValue>> = {}): Shape {
    return this.build({ type, id, attributes }).shape;
  }

  build(request: ShapeCreationRequest): ShapeCreationResult {
    const { type, id, attributes } = request;
    const result = synchronous(this.provider(type).create(Object.freeze({ type, id, attributes: Object.freeze({ ...attributes }) }), this.context));
    const { shape, summary } = result;
    if (!(shape instanceof Shape) || shape.id !== id || shape.type !== type ||
      (summary !== undefined && typeof summary !== 'string')) throw new Error(`invalid shape provider result: ${type}`);
    return summary === undefined ? { shape } : { shape, summary };
  }

  group(id: string): ContainerShape {
    const provider = [...this.#providers.values()].find(p => p.defaultGroup);
    if (!provider) throw new Error('no group provider');
    const shape = this.create(provider.type, id);
    if (!(shape instanceof ContainerShape)) throw new Error('invalid group provider');
    return shape;
  }
}
