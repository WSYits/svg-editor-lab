import type { Token } from '../cli/Tokenizer.js';
import type { CommandOutput } from '../cli/CommandOutput.js';
import type { CanvasView, ReadonlyShapeView } from './TreeDecorator.js';
import type { CreationDescription } from './ShapeProvider.js';
import type { Shape } from '../domain/Shape.js';

export type { Token, CommandOutput };


export interface CommandContext {
  readonly edits: import('../application/EditRequests.js').EditRequests;
  getTreeView(id?: string): import('../application/QueryView.js').TreeView;
  getCanvasSize(): { readonly width: number; readonly height: number };
  getDocument(): CanvasView;
  getShapeView(id: string): ReadonlyShapeView;
  getHelpSyntaxes(): readonly string[];
  getCreationTypes(): readonly string[];
  getCreationDescription(type: string): CreationDescription;
}

// Only the kernel can commit a returned request. No live session or history.
export interface EditCommand {
  execute(candidate: { findById(id: string): Shape | undefined }): { readonly summary: string };
}
export type DocumentRequest =
  | { readonly operation: 'newDocument'; readonly size?: readonly [number, number] }
  | { readonly operation: 'resize'; readonly size: readonly [number, number] }
  | { readonly operation: 'loadFile'; readonly path: string }
  | { readonly operation: 'writeFile'; readonly path?: string }
  | { readonly operation: 'restorePrevious' | 'restoreNext' };

export interface Command {
  readonly name: string;
  readonly syntax: string;
  readonly requiresDocument: boolean;
  readonly minArgs: number;
  readonly maxArgs: number;
  execute(args: readonly Token[], context: CommandContext): CommandOutput | EditCommand | DocumentRequest;
}
