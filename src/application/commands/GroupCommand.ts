import type { SvgDocument } from '../../domain/SvgDocument.js';
import { CommandResult } from '../CommandResult.js';
import { Command, type EditContext } from './Command.js';

export class GroupCommand extends Command {
  readonly #id: string;
  readonly #ids: readonly string[];

  constructor(newId: string, ids: readonly string[]) {
    super();
    this.#id = newId;
    this.#ids = Object.freeze([...ids]);
  }

  execute(candidate: SvgDocument, context?: EditContext): CommandResult {
    if (!context) throw new Error('missing group creation context');
    const group = candidate.group(this.#id, this.#ids, id => context.shapes.group(id));
    return new CommandResult(`${group.type}#${group.id} created with ${group.children.length} children`);
  }
}
