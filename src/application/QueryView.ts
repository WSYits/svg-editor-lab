import type { ReadonlyShapeView, TreeDecorationContext } from '../extensions/TreeDecorator.js';

export type ShapeView = ReadonlyShapeView;
export interface TreeView {
  readonly context: TreeDecorationContext;
  readonly width: number;
  readonly height: number;
  readonly subtree: boolean;
  readonly roots: readonly ShapeView[];
}
