import type { Plugin } from '../../src/extensions/index.js';
import { BoxTypeLabel } from './BoxTypeLabel.js';

export default {
  activate(context) {
    context.registerDecorator(new BoxTypeLabel());
  },
} satisfies Plugin;
