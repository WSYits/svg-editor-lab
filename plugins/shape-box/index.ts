import type { Plugin } from '../../src/extensions/index.js';
import { BoxProvider } from './BoxProvider.js';
import { BoxAttributeHandler } from './BoxAttributeHandler.js';

export default {
  activate(context) {
    context.registerShape(new BoxProvider());
    context.registerAttribute(new BoxAttributeHandler());
  },
} satisfies Plugin;
