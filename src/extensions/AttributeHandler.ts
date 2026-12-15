import type { Shape } from '../domain/Shape.js';
import type { ReadonlyShapeView } from './TreeDecorator.js';

export interface AttributeContext {
  /** Only the candidate target and its descendants are visible. */
  findShape(id: string): Shape | undefined;
}
export interface AttributeResult {
  readonly summary?: string;
}
export interface AttributeHandler {
  readonly name: string;
  handles(shape: ReadonlyShapeView, attribute: string): boolean;
  apply(context: AttributeContext, shapeId: string, attribute: string, value: string): AttributeResult;
}
