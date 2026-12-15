import type { SvgDocument } from '../../domain/SvgDocument.js';
import type { CommandResult } from '../CommandResult.js';

import type { AttributeHandler } from '../../extensions/AttributeHandler.js';
import type { ReadonlyShapeView } from '../../extensions/TreeDecorator.js';
import type { Shape } from '../../domain/Shape.js';
import type { ShapeFactory } from '../../domain/ShapeFactory.js';

export interface EditContext {
  readonly shapes: ShapeFactory;
  readonly handlers: readonly AttributeHandler[];
  view(shape: Shape): ReadonlyShapeView;
}

/** Synchronous editing behavior. The receiver is always an isolated candidate. */
export abstract class Command {
  abstract execute(candidate: SvgDocument, context?: EditContext): CommandResult;
}
