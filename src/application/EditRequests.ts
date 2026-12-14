import { CreateCommand } from './commands/CreateCommand.js';
import { DeleteCommand } from './commands/DeleteCommand.js';
import { MoveCommand } from './commands/MoveCommand.js';
import { ScaleCommand } from './commands/ScaleCommand.js';
import { SetAttributeCommand } from './commands/SetAttributeCommand.js';
import { GroupCommand } from './commands/GroupCommand.js';
import { UngroupCommand } from './commands/UngroupCommand.js';
import { AddToCommand } from './commands/AddToCommand.js';
import { FrontCommand } from './commands/FrontCommand.js';
import { BackCommand } from './commands/BackCommand.js';
import type { EditCommand } from '../extensions/Command.js';
import type { AttributeValue } from '../domain/Shape.js';

/** Public request builders; no access to a live document or commit operation. */
export class EditRequests {
  create(type: string, id: string, attributes: Readonly<Record<string, AttributeValue>>, parent?: string): EditCommand {
    return new CreateCommand(type, id, attributes, parent);
  }
  remove(id: string): EditCommand { return new DeleteCommand(id); }
  move(id: string, dx: number, dy: number): EditCommand { return new MoveCommand(id, dx, dy); }
  scale(id: string, factor: number): EditCommand { return new ScaleCommand(id, factor); }
  set(id: string, name: string, value: AttributeValue): EditCommand { return new SetAttributeCommand(id, name, value); }
  group(id: string, members: readonly string[]): EditCommand { return new GroupCommand(id, members); }
  ungroup(id: string): EditCommand { return new UngroupCommand(id); }
  addTo(parent: string, id: string): EditCommand { return new AddToCommand(parent, id); }
  front(id: string): EditCommand { return new FrontCommand(id); }
  back(id: string): EditCommand { return new BackCommand(id); }
}
