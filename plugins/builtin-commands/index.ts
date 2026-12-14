import { decimal, type Command, type CommandContext, type Plugin, type Token } from '../../src/extensions/index.js';
import { BuiltinCommand } from './BuiltinCommand.js';

function dimensions(args: readonly Token[]): readonly [number, number] {
  if (args.length !== 2) throw new Error('expected zero or two dimensions');
  return [decimal(args[0]!.value), decimal(args[1]!.value)];
}

function create(args: readonly Token[], context: CommandContext) {
  const description = context.getCreationDescription(args[0]!.value);
  let values = args.slice(2);
  let parentId: string | undefined;
  const suffix = values.at(-2);
  if (suffix?.value === 'in' && !suffix.quoted) {
    parentId = values.at(-1)!.value;
    values = values.slice(0, -2);
  }
  const minimum = description.parameters.filter(parameter => !parameter.optional).length;
  if (values.length < minimum || values.length > description.parameters.length) {
    throw new Error(`invalid creation parameters for ${args[0]!.value}`);
  }
  const attributes: Record<string, string | number> = {};
  values.forEach((token, index) => {
    const parameter = description.parameters[index]!;
    attributes[parameter.name] = parameter.kind === 'number' ? decimal(token.value) : token.value;
  });
  return context.edits.create(args[0]!.value, args[1]!.value, attributes, parentId);
}

export default {
  activate(context) {
    const add = (syntax: string, requiresDocument: boolean, min: number, max: number, run: Command['execute']) =>
      context.registerCommand(new BuiltinCommand(syntax, requiresDocument, min, max, run));

    add('init [w] [h]', false, 0, 2, a => a.length ? { operation: 'newDocument', size: dimensions(a) } : { operation: 'newDocument' });
    add('read <file.svg>', false, 1, 1, a => ({ operation: 'loadFile', path: a[0]!.value }));
    add('save [file.svg]', true, 0, 1, a => a.length ? { operation: 'writeFile', path: a[0]!.value } : { operation: 'writeFile' });
    add('canvas [w] [h]', true, 0, 2, (a, c) => a.length ? { operation: 'resize', size: dimensions(a) }
      : { kind: 'canvas', value: c.getCanvasSize() });
    add('create <type> <id> [params…] [in <containerId>]', true, 2, Infinity, create);
    add('delete <id>', true, 1, 1, (a, c) => c.edits.remove(a[0]!.value));
    add('move <id> <dx> <dy>', true, 3, 3, (a, c) => c.edits.move(a[0]!.value, decimal(a[1]!.value), decimal(a[2]!.value)));
    add('scale <id> <factor>', true, 2, 2, (a, c) => c.edits.scale(a[0]!.value, decimal(a[1]!.value)));
    add('set <id> <attr> <value>', true, 3, 3, (a, c) => c.edits.set(a[0]!.value, a[1]!.value, a[2]!.value));
    add('group <newGid> <id1> [id2…]', true, 2, Infinity, (a, c) => c.edits.group(a[0]!.value, a.slice(1).map(t => t.value)));
    add('ungroup <gid>', true, 1, 1, (a, c) => c.edits.ungroup(a[0]!.value));
    add('addto <gid> <id>', true, 2, 2, (a, c) => c.edits.addTo(a[0]!.value, a[1]!.value));
    add('front <id>', true, 1, 1, (a, c) => c.edits.front(a[0]!.value));
    add('back <id>', true, 1, 1, (a, c) => c.edits.back(a[0]!.value));
    add('tree [id]', true, 0, 1, (a, c) => ({ kind: 'tree', value: c.getTreeView(a[0]?.value) }));
    add('show <id>', true, 1, 1, (a, c) => ({ kind: 'shape', value: c.getShapeView(a[0]!.value) }));
    add('help', false, 0, 0, (_, c) => {
      const creation = c.getCreationTypes().map(type => {
        const parameters = c.getCreationDescription(type).parameters
          .map(p => p.optional ? `[${p.name}]` : `<${p.name}>`).join(' ');
        return `create ${type} <id>${parameters ? ` ${parameters}` : ''} [in <containerId>]`;
      });
      return { kind: 'help', value: Object.freeze([...c.getHelpSyntaxes(), ...creation]) };
    });
    add('undo', true, 0, 0, () => ({ operation: 'restorePrevious' }));
    add('redo', true, 0, 0, () => ({ operation: 'restoreNext' }));
  },
} satisfies Plugin;
