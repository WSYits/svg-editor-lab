import type { Command } from '../../src/extensions/index.js';

export class BuiltinCommand implements Command {
  readonly name: string;

  constructor(readonly syntax: string, readonly requiresDocument: boolean,
    readonly minArgs: number, readonly maxArgs: number, readonly execute: Command['execute']) {
    this.name = syntax.split(' ')[0]!;
    Object.freeze(this);
  }
}
