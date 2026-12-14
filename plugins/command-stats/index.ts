import type { Plugin } from '../../src/extensions/index.js';
import { StatsCommand } from './StatsCommand.js';

export default {
  activate(context) {
    context.registerCommand(new StatsCommand());
  },
} satisfies Plugin;
