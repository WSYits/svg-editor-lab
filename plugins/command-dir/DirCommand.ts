import type { Command, CommandOutput } from '../../src/extensions/index.js';
import type { DirectoryEntry, DirectoryReader } from './DirectoryReader.js';

export class DirCommand implements Command {
  readonly name = 'dir';
  readonly syntax = 'dir';
  readonly requiresDocument = false;
  readonly minArgs = 0;
  readonly maxArgs = 0;

  constructor(private readonly reader: DirectoryReader, private readonly cwd: () => string) {}

  execute(): CommandOutput {
    const path = this.cwd();
    let entries: readonly DirectoryEntry[];
    try {
      entries = this.reader.list(path);
    } catch {
      throw new Error(`cannot read directory: ${path}`);
    }
    const lines: string[] = [];
    for (const [kind, label] of [['directory', 'DIR'], ['file', 'FILE'], ['other', 'OTHER']] as const) {
      const names = entries.filter(entry => entry.kind === kind && entry.name !== '.' && entry.name !== '..')
        .map(entry => entry.name).sort();
      for (const name of names) lines.push(`[${label}]  ${name}`);
    }
    return { kind: 'lines', value: lines.length ? lines : ['(empty directory)'] };
  }
}
