import type { Category, Registration } from '../extensions/Registry.js';

const categories: readonly Category[] = ['shapes', 'commands', 'decorators', 'attributes'];

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validName(value: unknown): value is string {
  return typeof value === 'string' && /^[^\s\x00-\x1f\x7f-\x9f]+$/u.test(value);
}

export class PluginManifest {
  readonly name: string;
  readonly #declared: readonly string[];

  constructor(data: unknown) {
    if (!isRecord(data) || !validName(data.name)) throw new Error('invalid plugin manifest');
    this.name = data.name;
    const { contributes = {} } = data;
    if (!isRecord(contributes) || Object.keys(contributes).some(key => !categories.some(c => c === key))) {
      throw new Error('invalid contributes');
    }
    this.#declared = categories.flatMap(category => {
      const names: unknown = contributes[category] === undefined ? [] : contributes[category];
      if (!Array.isArray(names) || !names.every(validName) || new Set(names).size !== names.length) {
        throw new Error(`invalid contributes.${category}`);
      }
      return names.map(name => `${category}/${name}`);
    }).sort();
  }

  check(entries: readonly Registration[]): void {
    const actual = entries.map(([category, name]) => `${category}/${name}`).sort();
    if (actual.length !== this.#declared.length || actual.some((name, i) => name !== this.#declared[i])) {
      throw new Error(`plugin manifest mismatch: ${this.name} (declared: ${this.#declared.join(', ')}, registered: ${actual.join(', ')})`);
    }
  }
}
