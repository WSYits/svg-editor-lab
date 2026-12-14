import type { CanvasView, ReadonlyShapeView, TreeDecorationContext, TreeDecorator, TreeNodeView } from '../../src/extensions/index.js';

type Fields = Readonly<Record<string, string | number>>;

function sameFields(a: Fields, b: Fields): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && a[key] === b[key]);
}

export class ModifiedStarDecorator implements TreeDecorator {
  readonly name = 'modified-star';
  // A frozen context is shared by all lines of one tree query, including subtree queries.
  readonly #cache = new WeakMap<TreeDecorationContext, Set<string | undefined>>();

  decorate(node: TreeNodeView, context: TreeDecorationContext): string | undefined {
    if (!context.baseline) return '*';
    let changed = this.#cache.get(context);
    if (!changed) {
      changed = this.#compare(context.current, context.baseline);
      this.#cache.set(context, changed);
    }
    return changed.has('id' in node ? node.id : undefined) ? '*' : undefined;
  }

  #compare(current: CanvasView, baseline: CanvasView) {
    const saved = new Map<string, ReadonlyShapeView>();
    const index = (node: ReadonlyShapeView): void => {
      saved.set(node.id, node);
      node.children.forEach(index);
    };
    baseline.children.forEach(index);

    const changed = new Set<string | undefined>();
    const visit = (node: TreeNodeView, old: TreeNodeView | undefined, dirty: boolean): boolean => {
      dirty ||= !old || !sameFields(node.preserved, old.preserved) ||
        node.children.length !== old.children.length || node.children.some((child, i) => child.id !== old.children[i]!.id);
      // Visit every branch even when this parent is already dirty.
      for (const child of node.children) {
        const prior = saved.get(child.id);
        const ownChange = !prior || child.type !== prior.type || child.parentId !== prior.parentId ||
          child.isContainer !== prior.isContainer || !sameFields(child.attributes, prior.attributes);
        if (visit(child, prior, ownChange)) dirty = true;
      }
      if (dirty) changed.add('id' in node ? node.id : undefined);
      return dirty;
    };
    visit(current, baseline, current.width !== baseline.width || current.height !== baseline.height);
    return changed;
  }
}
