import { synchronous } from '../extensions/synchronous.js';
import type { Plugin, PluginContext } from '../extensions/Plugin.js';
import type { Registration, Registry } from '../extensions/Registry.js';
import { validName, type PluginManifest } from './PluginManifest.js';

export class RegistrationTransaction {
  readonly #base: Registry;
  readonly #entries: Registration[] = [];
  #state: 'new' | 'open' | 'closed' = 'new';
  #failure?: Error;
  #duplicate?: Error;

  constructor(base: Registry) { this.#base = base; }

  run(plugin: Plugin, manifest: PluginManifest, options: unknown): Registry {
    const context: PluginContext = {
      registerCommand: item => this.#register(() => ['commands', item.name, item]),
      registerShape: item => this.#register(() => ['shapes', item.type, item]),
      registerAttribute: item => this.#register(() => ['attributes', item.name, item]),
      registerDecorator: item => this.#register(() => ['decorators', item.name, item]),
    };
    if (this.#state !== 'new') throw new Error('registration transaction already used');
    this.#state = 'open';
    try {
      const result: unknown = plugin.activate(Object.freeze(context), options);
      if (result !== undefined) {
        // A rejected async activation must not surface later as an unhandled rejection.
        void Promise.resolve(result).catch(() => {});
        throw new Error('activation must be synchronous and return void');
      }
      if (this.#failure) throw this.#failure;
    } catch (error) {
      if (this.#duplicate) throw this.#duplicate;
      const cause = this.#failure ?? error;
      throw new Error(`plugin failed to activate: ${manifest.name} (${cause instanceof Error ? cause.message : String(cause)})`);
    } finally {
      this.#state = 'closed';
    }
    manifest.check(this.#entries);
    return this.#base.withEntries(this.#entries);
  }

  #register(read: () => Registration): void {
    if (this.#state !== 'open') throw new Error('plugin context closed');
    if (this.#failure) throw this.#failure;
    try {
      const entry = read();
      const [category, name, item] = entry;
      if (!validName(name)) throw new Error('invalid registration name');
      if (this.#base.get(category, name) || this.#entries.some(([c, n]) => c === category && n === name)) {
        this.#duplicate = new Error(`duplicate registration: ${category}/${name}`);
        throw this.#duplicate;
      }
      if (category === 'commands') {
        if (typeof item.execute !== 'function' || typeof item.requiresDocument !== 'boolean' ||
          typeof item.syntax !== 'string' || item.syntax.split(' ')[0] !== name || /[\r\n]/u.test(item.syntax) ||
          !Number.isSafeInteger(item.minArgs) || item.minArgs < 0 || item.maxArgs < item.minArgs ||
          !(Number.isSafeInteger(item.maxArgs) || item.maxArgs === Infinity)) throw new Error('invalid command');
      } else if (category === 'shapes') {
        if (!validName(item.displayType) || typeof item.create !== 'function' || typeof item.editableKind !== 'function' ||
          typeof item.matchesSvg !== 'function' || typeof item.toSvg !== 'function' || typeof item.fromSvg !== 'function') {
          throw new Error('invalid shape provider');
        }
        const svg = synchronous(item.describeSvg());
        const { parameters } = synchronous(item.describeCreation());
        if (!validName(svg.tag) || !['base', 'extension'].includes(svg.priority) ||
          !['container', 'text', 'empty'].includes(svg.content) || !Array.isArray(svg.numericAttributes) ||
          !svg.numericAttributes.every(validName) || !Array.isArray(parameters) ||
          parameters.some(p => !validName(p.name) || !['string', 'number'].includes(p.kind) ||
            typeof p.optional !== 'boolean') || new Set(parameters.map(p => p.name)).size !== parameters.length) {
          throw new Error('invalid shape description');
        }
        // Once the built-in XML vocabulary is installed, extensions must
        // encode through it so files remain readable without the plugin.
        const bases = this.#base.all('shapes').map(p => synchronous(p.describeSvg())).filter(d => d.priority === 'base');
        if (bases.length && (svg.priority === 'base' || item.defaultGroup ||
          !bases.some(d => d.tag === svg.tag && d.content === svg.content))) {
          throw new Error('incompatible SVG description');
        }
      } else if (category === 'attributes') {
        if (typeof item.handles !== 'function' || typeof item.apply !== 'function') throw new Error('invalid attribute handler');
      } else if (typeof item.decorate !== 'function') throw new Error('invalid tree decorator');
      this.#entries.push(entry);
    } catch (error) {
      // Poison the entire transaction even when activate catches this exception.
      this.#failure = error instanceof Error ? error : new Error('invalid registration');
      throw this.#failure;
    }
  }
}
