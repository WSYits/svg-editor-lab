import type { AttributeValue } from '../../domain/Shape.js';
import type { SvgDocument } from '../../domain/SvgDocument.js';
import { CommandResult } from '../CommandResult.js';
import { Command, type EditContext } from './Command.js';

export class CreateCommand extends Command {
  readonly #type: string;
  readonly #id: string;
  readonly #attributes: Readonly<Record<string, AttributeValue>>;
  readonly #parentId: string | undefined;

  constructor(type: string, id: string, attributes: Readonly<Record<string, AttributeValue>> = {}, parentId?: string) {
    super();
    this.#type = type;
    this.#id = id;
    this.#attributes = Object.freeze({ ...attributes });
    this.#parentId = parentId;
  }

  execute(candidate: SvgDocument, context?: Pick<EditContext, 'shapes'>): CommandResult {
    if (!context) throw new Error('missing shape creation context');
    const { shape, summary } = context.shapes.build({ type: this.#type, id: this.#id, attributes: this.#attributes });
    candidate.insert(shape, this.#parentId);
    return new CommandResult(summary ?? `${shape.type}#${shape.id} created${this.#parentId === undefined ? '' : ` in ${candidate.findById(this.#parentId)!.type}#${this.#parentId}`}`);
  }
}
