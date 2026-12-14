import type { Command } from './Command.js';
import type { ShapeProvider } from './ShapeProvider.js';
import type { TreeDecorator } from './TreeDecorator.js';
import type { AttributeHandler } from './AttributeHandler.js';

export interface Contributions {
  commands: Command;
  shapes: ShapeProvider;
  attributes: AttributeHandler;
  decorators: TreeDecorator;
}
export type Category = keyof Contributions;
export type Registration = {
  [K in Category]: readonly [K, string, Contributions[K]]
}[Category];

/** Immutable ordered snapshot. A host publishes a new snapshot only after validation. */
export class Registry {
  readonly #entries = new Map<string, Registration>();

  constructor(entries: readonly Registration[] = []) {
    for (const entry of entries) {
      const key = entry[0] + '/' + entry[1];
      if (this.#entries.has(key)) throw new Error('duplicate registration: ' + key);
      this.#entries.set(key, Object.freeze(entry));
    }
  }

  get<K extends Category>(category: K, name: string): Contributions[K] | undefined {
    return this.#entries.get(category + '/' + name)?.[2] as Contributions[K] | undefined;
  }

  all<K extends Category>(category: K): readonly Contributions[K][] {
    return Object.freeze([...this.#entries.values()].filter(([kind]) => kind === category)
      .map(entry => entry[2] as Contributions[K]));
  }

  withEntries(entries: readonly Registration[]): Registry {
    return new Registry([...this.#entries.values(), ...entries]);
  }
}
