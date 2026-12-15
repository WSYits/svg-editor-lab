import { ContainerShape } from '../../src/extensions/index.js';

export class GroupShape extends ContainerShape {
  get type(): string { return 'g'; }

  clone(): GroupShape {
    const copy = new GroupShape(this.id, this.children.map(child => child.clone()));
    this.copyCommonStateTo(copy);
    return copy;
  }
}
