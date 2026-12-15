import { synchronous } from '../../extensions/synchronous.js';
import type { AttributeValue } from '../../domain/Shape.js';
import type { SvgDocument } from '../../domain/SvgDocument.js';
import { CommandResult } from '../CommandResult.js';
import { decimal } from '../decimal.js';
import { Command, type EditContext } from './Command.js';

export class SetAttributeCommand extends Command {
  readonly #id: string;
  readonly #attribute: string;
  readonly #value: AttributeValue;

  constructor(id: string, attribute: string, value: AttributeValue) {
    super();
    this.#id = id;
    this.#attribute = attribute;
    this.#value = value;
  }

  execute(candidate: SvgDocument, context?: EditContext): CommandResult {
    const shape = candidate.findById(this.#id);
    if (shape === undefined) throw new Error(`no such shape: ${this.#id}`);
    const name = this.#attribute;
    let value = this.#value;
    if (context) {
      if (context.handlers.length) {
        const view = context.view(shape);
        const matches = context.handlers.filter(handler => {
          const hit = synchronous(handler.handles(view, name));
          if (typeof hit !== 'boolean') throw new Error('invalid attribute match');
          return hit;
        });
        if (matches.length > 1) throw new Error(`ambiguous attribute handler: ${shape.id}/${name}`);
        if (matches[0]) {
          const allowed = new Set<string>();
          const visit = (node: typeof view): void => { allowed.add(node.id); node.children.forEach(visit); };
          visit(view);
          const scope = Object.freeze({
            findShape: (id: string) => allowed.has(id) ? candidate.findById(id) : undefined,
          });
          const result = synchronous(matches[0].apply(scope, shape.id, name, String(value)));
          if (!result || typeof result !== 'object' || 'then' in result) throw new Error('invalid attribute result');
          return new CommandResult(result.summary ?? `${shape.type}#${shape.id} updated: ${name}=${value}`);
        }
      }
      const kind = context.shapes.attributeKind(shape.type, name);
      if (kind === 'number' && typeof value === 'string') value = decimal(value);
    }
    shape.setAttribute(name, value);
    return new CommandResult(`${shape.type}#${shape.id} updated: ${name}=${value}`);
  }
}
