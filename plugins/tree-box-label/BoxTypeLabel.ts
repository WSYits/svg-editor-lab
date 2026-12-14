import type { TreeDecorator, TreeNodeView } from '../../src/extensions/index.js';

export class BoxTypeLabel implements TreeDecorator {
  readonly name = 'box-type-label';

  decorate(node: TreeNodeView): string | undefined {
    return 'type' in node && node.type === 'box' ? '(box)' : undefined;
  }
}
