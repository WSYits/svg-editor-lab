import { readFileSync, statSync } from 'node:fs';
import { findPackageJSON, registerHooks } from 'node:module';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isRecord, PluginManifest } from './PluginManifest.js';
import type { PluginHost } from './PluginHost.js';
import type { Plugin } from '../extensions/Plugin.js';

interface Selection {
  readonly module: string;
  readonly enabled?: boolean;
  readonly options?: unknown;
}
export interface CodePlugin extends Selection {
  readonly load: () => Promise<{ default: Plugin }>;
}

function isSelection(value: unknown): value is Selection {
  return isRecord(value) && typeof value.module === 'string' && value.module.trim() !== '' &&
    (value.enabled === undefined || typeof value.enabled === 'boolean');
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export class PluginLoader {
  readonly #host: PluginHost;
  readonly #config: string;

  constructor(host: PluginHost, config = 'plugins.config.json') {
    this.#host = host;
    this.#config = resolve(config);
  }

  async loadConfig(): Promise<void> {
    let entries: Selection[];
    try {
      const data = readJson(this.#config);
      if (!isRecord(data) || !Array.isArray(data.plugins) || !data.plugins.every(isSelection)) {
        throw new Error('invalid config');
      }
      entries = data.plugins;
    } catch {
      this.#host.report('invalid plugin config');
      return;
    }
    for (const entry of entries) await this.#load(entry);
  }

  async loadCode(entries: readonly CodePlugin[]): Promise<void> {
    for (const entry of entries) await this.#load(entry, entry.load);
  }

  async #load({ module, enabled, options }: Selection, load?: CodePlugin['load']): Promise<void> {
    if (enabled === false) return;
    try {
      const located = this.#locate(module);
      if (!located) {
        this.#host.report(`plugin not found: ${module}`);
        return;
      }
      const manifest = new PluginManifest(located.data);
      const exports: unknown = await (load ? load() : import(located.url));
      this.#host.activate(module, exports, manifest, options);
    } catch (error) {
      // Resolution is complete before evaluation. Missing transitive imports are load failures.
      this.#host.report(`plugin failed to load: ${module} (${error instanceof Error ? error.message : String(error)})`);
    }
  }

  #locate(module: string): { data: unknown; url: string } | undefined {
    let manifest: string | undefined;
    let url: string;
    if (module.startsWith('.') || isAbsolute(module)) {
      const path = resolve(dirname(this.#config), module);
      const stat = statSync(path, { throwIfNoEntry: false });
      if (!stat) return undefined;
      if (stat.isDirectory()) {
        manifest = join(path, 'package.json');
        const data = readJson(manifest);
        if (!isRecord(data) || typeof data.main !== 'string' || !data.main) throw new Error('missing plugin entry');
        const entry = resolve(path, data.main);
        if (!statSync(entry, { throwIfNoEntry: false })?.isFile()) return undefined;
        return { data, url: pathToFileURL(entry).href };
      } else {
        url = pathToFileURL(path).href;
        manifest = findPackageJSON(new URL(url));
      }
    } else {
      const parentURL = pathToFileURL(this.#config).href;
      // Node's unflagged import.meta.resolve uses the caller as parent. Override only
      // for this synchronous lookup, retaining the ESM "import" export conditions.
      const hook = registerHooks({ resolve: (name, context, next) => next(name, { ...context, parentURL }) });
      try {
        url = import.meta.resolve(module);
      } catch (error) {
        if (isRecord(error) && error.code === 'ERR_MODULE_NOT_FOUND') return undefined;
        throw error;
      } finally {
        hook.deregister();
      }
      manifest = findPackageJSON(module, parentURL);
    }
    if (!manifest) throw new Error('missing plugin manifest');
    if (!statSync(fileURLToPath(url), { throwIfNoEntry: false })?.isFile()) return undefined;
    return { data: readJson(manifest), url };
  }
}
