import type { Plugin } from '../extensions/Plugin.js';
import { Registry } from '../extensions/Registry.js';
import { isRecord, type PluginManifest } from './PluginManifest.js';
import { RegistrationTransaction } from './RegistrationTransaction.js';

function isPlugin(value: unknown): value is Plugin {
  return isRecord(value) && typeof value.activate === 'function';
}

export class PluginHost {
  #registry = new Registry();
  readonly #report: (message: string) => void;

  constructor(report: (message: string) => void = console.error) { this.#report = report; }

  get registry(): Registry { return this.#registry; }

  report(message: string): void {
    this.#report('error: ' + message.replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/gu, ' '));
  }

  activate(module: string, exports: unknown, manifest: PluginManifest, options?: unknown): void {
    if (!isRecord(exports) || !Object.hasOwn(exports, 'default')) {
      this.report(`plugin has no default export: ${module}`);
      return;
    }
    const plugin = exports.default;
    if (!isPlugin(plugin)) {
      this.report(`plugin failed to load: ${module} (invalid default export)`);
      return;
    }
    try {
      this.#registry = new RegistrationTransaction(this.#registry).run(plugin, manifest, options);
    } catch (error) {
      this.report(error instanceof Error ? error.message : String(error));
    }
  }
}
