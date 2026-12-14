import type { Plugin } from '../../src/extensions/index.js';
import { DirCommand } from './DirCommand.js';
import { NodeDirectoryAdapter } from './NodeDirectoryAdapter.js';

export default {
  activate(context) {
    context.registerCommand(new DirCommand(new NodeDirectoryAdapter(), () => process.cwd()));
  },
} satisfies Plugin;
