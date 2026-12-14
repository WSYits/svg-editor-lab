import type { Shape, AttributeValue } from '../domain/Shape.js';
import type { AttributeKind, CreationDescription, SvgShapeDescription as BaseDescription } from '../domain/ShapeFactory.js';

export type { AttributeKind, CreationDescription };
export interface SvgShapeDescription extends BaseDescription {
  readonly tag: string;
  readonly priority: 'base' | 'extension';
}

export interface ShapeCreationRequest {
  readonly type: string;
  readonly id: string;
  readonly attributes: Readonly<Record<string, AttributeValue>>;
}
export interface ShapeCreationResult {
  readonly shape: Shape;
  readonly summary?: string;
}
export interface ShapeCreationContext {
  create(request: ShapeCreationRequest): ShapeCreationResult;
}

// Codec owns XML, recursion, validation and escaping. Providers convert one node.
export interface SvgElementData {
  readonly tag: string;
  readonly attributes: Readonly<Record<string, AttributeValue>>;
  readonly text?: string;
}
export interface SvgElementView extends SvgElementData {
  readonly id: string;
}

export interface ShapeProvider {
  readonly type: string;
  readonly displayType: string;
  describeCreation(): CreationDescription;
  editableKind(attribute: string): AttributeKind | undefined;
  describeSvg(): SvgShapeDescription;
  create(request: ShapeCreationRequest, context: ShapeCreationContext): ShapeCreationResult;
  matchesSvg(element: SvgElementView): boolean;
  fromSvg(element: SvgElementView, children: readonly Shape[], context: ShapeCreationContext): Shape;
  toSvg(shape: Shape): SvgElementData;
}
