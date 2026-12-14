import type { Command } from './Command.js';
import type { ShapeProvider } from './ShapeProvider.js';
import type { AttributeHandler } from './AttributeHandler.js';
import type { TreeDecorator } from './TreeDecorator.js';

export interface PluginContext {
  registerCommand(command: Command): void;
  registerShape(provider: ShapeProvider): void;
  registerAttribute(handler: AttributeHandler): void;
  registerDecorator(decorator: TreeDecorator): void;
}

/** Stateless default export. Create fresh contributions on each synchronous activation. */
export interface Plugin {
  activate(context: PluginContext, options?: unknown): void;
}
