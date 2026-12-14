import type { Plugin } from '../../src/extensions/index.js';
import { ModifiedStarDecorator } from './ModifiedStarDecorator.js';

export default {
  activate(context) {
    context.registerDecorator(new ModifiedStarDecorator());
  },
} satisfies Plugin;
