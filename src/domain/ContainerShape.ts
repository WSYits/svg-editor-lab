import { Shape, type AttributeValue } from './Shape.js';
import { TreeOwnership } from './TreeOwnership.js';

export abstract class ContainerShape extends Shape {
  readonly #constraint: (children: readonly Shape[]) => void;

  constructor(id: string, children: readonly Shape[] = [], constraint: (children: readonly Shape[]) => void = () => {}) {
    super(id);
    // Validate before claiming children, without virtual calls during construction.
    this.#constraint = constraint;
    const initial = Object.freeze([...children]);
    constraint(initial);
    TreeOwnership.initializeGroup(this, initial);
  }

  canUngroup(): boolean { return true; }
  validateChildren(children: readonly Shape[]): void { this.#constraint(children); }

  override get children(): readonly Shape[] {
    return TreeOwnership.childrenOf(this);
  }

  move(dx: number, dy: number): void {
    this.requireNumber(dx, 'dx');
    this.requireNumber(dy, 'dy');
    this.transform(child => child.move(dx, dy));
  }

  scale(factor: number): void {
    this.requireScaleFactor(factor);
    this.transform(child => child.scale(factor));
  }

  abstract override clone(): ContainerShape;

  protected getOwnAttributes(): Readonly<Record<string, AttributeValue>> {
    return {};
  }

  protected setOwnAttribute(attribute: string, _value: AttributeValue): void {
    throw new Error(`unknown attribute: ${attribute}`);
  }

  private transform(operation: (child: Shape) => void): void {
    const before = this.children.flatMap(child => TreeOwnership.nodes(child))
      .map(shape => ({ shape, attributes: shape.getAttributes() }));
    try {
      for (const child of this.children) operation(child);
    } catch (error) {
      // Built-in setters accept these previously valid primitive values. Geometry
      // never changes styles or membership, so restoring attributes preserves ids
      // and object identity without allocating replacement nodes.
      for (const { shape, attributes } of before) {
        for (const [attribute, value] of Object.entries(attributes)) {
          if (attribute !== 'id') shape.setAttribute(attribute, value);
        }
      }
      throw error;
    }
  }
}
