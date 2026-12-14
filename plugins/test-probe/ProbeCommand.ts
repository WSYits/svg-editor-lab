import type { Command, CommandOutput } from '../../src/extensions/index.js';

/** ESM test fixture only. Never included in default assembly. */
export class ProbeCommand implements Command {
  readonly name = 'probe';
  readonly syntax = 'probe';
  readonly requiresDocument = false;
  readonly minArgs = 0;
  readonly maxArgs = 0;
  readonly #message: string;
  #calls = 0;

  constructor(message: string) { this.#message = message; }

  execute(): CommandOutput {
    return { kind: 'lines', value: [this.#message, String(++this.#calls)] };
  }
}
