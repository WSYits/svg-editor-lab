import type { Plugin } from '../../src/extensions/index.js';
import { ProbeCommand } from './ProbeCommand.js';

export default {
  activate(context, options) {
    if (typeof options !== 'string') throw new Error('expected string');
    context.registerCommand(new ProbeCommand(options));
  },
} satisfies Plugin;
