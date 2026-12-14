import { synchronous } from '../extensions/synchronous.js';
import type { EditorService } from '../application/EditorService.js';
import { EditRequests } from '../application/EditRequests.js';
import type { CommandContext, DocumentRequest } from '../extensions/Command.js';
import { Tokenizer } from './Tokenizer.js';
import { Presenter } from './Presenter.js';
import type { CommandOutput } from './CommandOutput.js';

export class CommandDispatcher {
  readonly #context: CommandContext;

  constructor(private readonly service: EditorService, private readonly tokenizer = new Tokenizer(),
    private readonly presenter = new Presenter(service.registry.all('decorators'))) {
    const context: CommandContext = {
      edits: Object.freeze(new EditRequests()),
      getDocument: () => service.getDocument(),
      getCanvasSize: () => service.getCanvasSize(),
      getTreeView: id => service.getTreeView(id),
      getShapeView: id => service.getShapeView(id),
      getHelpSyntaxes: () => this.getHelpSyntaxes(),
      getCreationTypes: () => service.getCreationTypes(),
      getCreationDescription: type => service.getCreationDescription(type),
    };
    this.#context = Object.freeze(context);
  }

  dispatch(line: string): string { return this.presenter.output(this.execute(line)); }

  execute(line: string): CommandOutput {
    const tokens = this.tokenizer.tokenize(line);
    if (tokens.length === 0) return Object.freeze({ kind: 'empty' });
    const command = this.service.registry.get('commands', tokens[0]!.value);
    if (!command) throw new Error(`unknown command: ${tokens[0]!.value}`);
    if (command.requiresDocument && !this.service.hasDocument) {
      throw new Error("no document. use 'init' or 'read' first");
    }
    const args = Object.freeze(tokens.slice(1));
    if (args.length < command.minArgs || args.length > command.maxArgs) throw new Error(`usage: ${command.syntax}`);
    const result = synchronous(command.execute(args, this.#context));
    if (!result || typeof result !== 'object') throw new Error('invalid command result');
    if ('kind' in result) {
      if (!this.#validOutput(result)) throw new Error('invalid command result');
      return Object.freeze(result);
    }
    if ('operation' in result) return this.#document(result);
    if (typeof result.execute !== 'function') throw new Error('invalid command result');
    return this.#summary(this.service.execute(result));
  }

  // Reject malformed plugin data before REPL presentation (a fatal IO boundary).
  #validOutput(output: CommandOutput): boolean {
    const lines = (data: unknown) => Array.isArray(data) && Array.from(data).every(line => typeof line === 'string');
    switch (output.kind) {
      case 'empty': return true;
      case 'lines': case 'help': return lines(output.value);
      case 'summary': return typeof output.value?.summary === 'string';
      case 'io': return typeof output.value?.summary === 'string' && lines(output.value.warnings);
      case 'canvas': return Number.isFinite(output.value?.width) && Number.isFinite(output.value?.height);
      case 'tree': return !!output.value?.context?.current && Array.isArray(output.value.roots);
      case 'shape': return typeof output.value?.displayType === 'string' && typeof output.value.id === 'string' &&
        !!output.value.attributes && (output.value.parentId === undefined || typeof output.value.parentDisplayType === 'string');
      default: return false;
    }
  }

  getHelpSyntaxes(): readonly string[] {
    return Object.freeze(this.service.registry.all('commands').map(command => command.syntax));
  }

  // Application requests are independent of the registered command names.
  #document(request: DocumentRequest): CommandOutput {
    switch (request.operation) {
      case 'newDocument': return this.#summary(this.service.init(request.size?.[0], request.size?.[1]));
      case 'resize': return this.#summary(this.service.resizeCanvas(...request.size));
      case 'loadFile': return Object.freeze({ kind: 'io', value: this.service.read(request.path) });
      case 'writeFile': return Object.freeze({ kind: 'io', value: this.service.save(request.path) });
      case 'restorePrevious': return this.#summary(this.service.undo());
      case 'restoreNext': return this.#summary(this.service.redo());
      default: throw new Error('invalid document request');
    }
  }

  #summary(value: { readonly summary: string }): CommandOutput { return Object.freeze({ kind: 'summary', value }); }
}
