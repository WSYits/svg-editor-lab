import type { Shape, AttributeValue } from '../domain/Shape.js';
export type AttributeKind = 'number' | 'string';
export interface CreationParameter {
  readonly name: string;
  readonly kind: AttributeKind;
  readonly optional: boolean;
}
export interface CreationDescription {
  readonly parameters: readonly CreationParameter[];
}
export interface SvgShapeDescription {
  readonly numericAttributes: readonly string[];
  readonly content: 'container' | 'text' | 'empty';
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
  readonly preserved: Readonly<Record<string, string>>;
  readonly id: string;
}

export interface ShapeProvider {
  readonly type: string;
  readonly displayType: string;
  readonly defaultGroup?: boolean;
  describeCreation(): CreationDescription;
  editableKind(attribute: string): AttributeKind | undefined;
  describeSvg(): SvgShapeDescription;
  create(request: ShapeCreationRequest, context: ShapeCreationContext): ShapeCreationResult;
  matchesSvg(element: SvgElementView): boolean;
  fromSvg(element: SvgElementView, children: readonly Shape[], context: ShapeCreationContext): Shape;
  toSvg(shape: Shape): SvgElementData;
}
