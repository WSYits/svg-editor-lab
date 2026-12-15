import { PluginHost } from './PluginHost.js';
import { PluginLoader } from './PluginLoader.js';
import { fileURLToPath } from 'node:url';

const config = fileURLToPath(new URL('../../../plugins.config.json', import.meta.url));

export async function defaults(report?: (message: string) => void): Promise<PluginHost> {
  const host = new PluginHost(report);
  await new PluginLoader(host, config).loadCode([
    { module: './plugins/builtin-shapes', load: () => import('../../plugins/builtin-shapes/index.js') },
    { module: './plugins/builtin-commands', load: () => import('../../plugins/builtin-commands/index.js') },
  ]);
  return host;
}

// Built-ins are common to both modes. Only optional plugins come from the selection.
export async function assemble(args: readonly string[]): Promise<PluginHost> {
  const host = await defaults();
  if (args.length === 1 && args[0] === '--builtins') return host;
  if (args.length === 0) {
    await new PluginLoader(host, config).loadCode([
      { module: './plugins/command-stats', load: () => import('../../plugins/command-stats/index.js') },
      { module: './plugins/command-dir', load: () => import('../../plugins/command-dir/index.js') },
      { module: './plugins/shape-box', load: () => import('../../plugins/shape-box/index.js') },
      { module: './plugins/tree-box-label', load: () => import('../../plugins/tree-box-label/index.js') },
      { module: './plugins/tree-star', load: () => import('../../plugins/tree-star/index.js') },
    ]);
  } else if (args.length !== 2 || args[0] !== '--config' || !args[1]?.trim()) {
    host.report('invalid plugin config');
  } else {
    await new PluginLoader(host, args[1]).loadConfig();
  }
  return host;
}
