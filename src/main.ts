import { assemble } from './host/defaults.js';
import { EditorService } from './application/EditorService.js';
import { CommandDispatcher } from './cli/CommandDispatcher.js';
import { Presenter } from './cli/Presenter.js';
import { Repl } from './cli/Repl.js';
import { Tokenizer } from './cli/Tokenizer.js';
import { ConsoleTerminal } from './io/ConsoleTerminal.js';
import { LocalFileStore } from './io/LocalFileStore.js';

const { registry } = await assemble(process.argv.slice(2));
const presenter = new Presenter(registry.all('decorators'));
const service = new EditorService(registry, undefined, undefined, new LocalFileStore());
const dispatcher = new CommandDispatcher(service, new Tokenizer(), presenter);
process.exitCode = await new Repl(dispatcher, new ConsoleTerminal(), presenter).run();
