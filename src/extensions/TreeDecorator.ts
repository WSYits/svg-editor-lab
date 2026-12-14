import type { ShapeView } from '../application/QueryView.js';

export interface ReadonlyShapeView extends ShapeView {
  readonly displayType: string;
  readonly isContainer: boolean;
  readonly preserved: Readonly<Record<string, string>>;
  readonly children: readonly ReadonlyShapeView[];
}
export interface CanvasView {
  readonly width: number;
  readonly height: number;
  readonly preserved: Readonly<Record<string, string>>;
  readonly children: readonly ReadonlyShapeView[];
}
export type TreeNodeView = CanvasView | ReadonlyShapeView;
export interface TreeDecorationContext {
  readonly current: CanvasView;
  readonly baseline: CanvasView | undefined;
}
export interface TreeDecorator {
  readonly name: string;
  decorate(node: TreeNodeView, context: TreeDecorationContext): string | undefined;
}
