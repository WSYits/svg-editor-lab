import { ContainerShape, type Shape } from '../../src/extensions/index.js';

export class BoxShape extends ContainerShape {
  get type(): string { return 'box'; }

  constructor(id: string, children: readonly Shape[]) {
    super(id, children, nodes => {
      if (!nodes.some(node => node.id === id + '-rect' && node.type === 'rect') ||
          !nodes.some(node => node.id === id + '-label' && node.type === 'text')) {
        throw new Error(`invalid box structure: ${id} (requires direct rect#${id}-rect and text#${id}-label)`);
      }
    });
  }

  override canUngroup(): boolean { return false; }

  clone(): BoxShape {
    const copy = new BoxShape(this.id, this.children.map(child => child.clone()));
    this.copyCommonStateTo(copy);
    return copy;
  }
}
