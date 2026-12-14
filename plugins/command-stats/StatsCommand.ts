import type { Command, CommandContext, CommandOutput, ReadonlyShapeView, Token } from '../../src/extensions/index.js';

export class StatsCommand implements Command {
  readonly name = 'stats';
  readonly syntax = 'stats';
  readonly requiresDocument = true;
  readonly minArgs = 0;
  readonly maxArgs = 0;

  execute(_args: readonly Token[], context: Pick<CommandContext, 'getDocument'>): CommandOutput {
    const counts = new Map<string, number>();
    let total = 0;
    let containers = 0;
    const visit = (node: ReadonlyShapeView): void => {
      if (node.isContainer) {
        containers++;
        node.children.forEach(visit);
      } else {
        total++;
        counts.set(node.type, (counts.get(node.type) ?? 0) + 1);
      }
    };
    context.getDocument().children.forEach(visit);
    const parts = Array.from(counts, ([type, count]) => `${type}: ${count}`);
    parts.push(`(total ${total}, containers ${containers})`);
    return { kind: 'lines', value: [parts.join('  ')] };
  }
}
