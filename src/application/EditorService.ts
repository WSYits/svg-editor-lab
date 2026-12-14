import { synchronous } from '../extensions/synchronous.js';
import { Command } from './commands/Command.js';
import type { Shape } from '../domain/Shape.js';
import type { AttributeKind, CreationDescription } from '../domain/ShapeFactory.js';
import type { ShapeView, TreeView } from './QueryView.js';
import { SvgDocument } from '../domain/SvgDocument.js';
import type { Registry } from '../extensions/Registry.js';
import type { EditCommand } from '../extensions/Command.js';
import type { CanvasView, ReadonlyShapeView } from '../extensions/TreeDecorator.js';
import { ContainerShape } from '../domain/ContainerShape.js';
import { CommandResult } from './CommandResult.js';
import { EditorSession, type CanvasSize } from './EditorSession.js';
import { HistoryManager } from './HistoryManager.js';
import { SvgCodec } from '../svg/SvgCodec.js';
import type { FileStore } from '../io/FileStore.js';
import { DocumentIoResult } from './DocumentIoResult.js';

interface EditorState {
  readonly session: EditorSession;
  readonly history: HistoryManager;
  readonly baseline: CanvasView | undefined;
}

export interface HistoryStatus {
  readonly undoCount: number;
  readonly redoCount: number;
  readonly disabled: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

export class EditorService {
  #state: EditorState;
  #busy = false;
  readonly #files: FileStore | undefined;
  readonly #codec: SvgCodec;

  constructor(readonly registry: Registry, session = new EditorSession(), history = new HistoryManager(), fileStore?: FileStore, codec = new SvgCodec(registry.all('shapes'))) {
    this.#files = fileStore;
    this.#codec = codec;
    if (!session.hasDocument && (history.undoCount > 0 || history.redoCount > 0)) {
      throw new Error('nonempty history requires a document');
    }
    const saved = session.defaultSavePath === undefined ? undefined : session.getDocumentSnapshot();
    this.#state = Object.freeze({ session, history, baseline: saved && this.#canvas(saved) });
  }

  get hasDocument(): boolean { return this.#state.session.hasDocument; }
  get defaultSavePath(): string | undefined { return this.#state.session.defaultSavePath; }

  getDocumentSnapshot(): SvgDocument | undefined {
    return this.#state.session.getDocumentSnapshot();
  }

  getHistoryStatus(): HistoryStatus {
    const history = this.#state.history;
    return Object.freeze({ undoCount: history.undoCount, redoCount: history.redoCount,
      disabled: history.disabled, canUndo: history.canUndo, canRedo: history.canRedo });
  }

  init(width?: number, height?: number): CommandResult {
    return this.#run(() => {
      if ((width === undefined) !== (height === undefined)) {
        throw new Error('init requires zero or two dimensions');
      }
      const document = width === undefined ? new SvgDocument() : new SvgDocument(width, height!);
      return this.#boundary(document, undefined, undefined, `canvas ${document.width}x${document.height} created`);
    });
  }

  read(path: string): DocumentIoResult {
    return this.#run(() => {
      const decoded = this.#fileStore().read(path);
      const { document, warnings } = this.#codec.decode(decoded);
      const next = this.#prepareBoundary(document, path, this.#canvas(document));
      const result = this.#ioResult(document, `read ${path}`, warnings);
      this.#publish(next);
      return result;
    });
  }

  save(path?: string): DocumentIoResult {
    return this.#run(() => {
      const current = this.#state.session;
      const document = this.#snapshot(current);
      const target = path ?? current.defaultSavePath;
      if (target === undefined) throw new Error('no save path. provide a file path');
      const files = this.#fileStore();
      const source = this.#codec.encode(document);
      const next = this.#prepareBoundary(document, target, this.#canvas(document));
      const result = this.#ioResult(document, `saved to ${target}`);
      // Complete all allocations, cloning, history and result preparation first.
      // FileStore.write returns only after replacement, with no post-success work.
      files.write(target, source);
      this.#publish(next);
      return result;
    });
  }

  #fileStore(): FileStore {
    if (!this.#files) throw new Error('file store is not configured');
    return this.#files;
  }

  #ioResult(document: SvgDocument, summary: string, warnings: readonly string[] = []): DocumentIoResult {
    const count = (nodes: readonly Shape[]): number => nodes.reduce((sum, node) => sum + 1 + count(node.children), 0);
    return new DocumentIoResult(`${summary} (${count(document.roots)} elements)`, warnings);
  }

  getCanvasSize(): CanvasSize {
    const session = this.#state.session;
    this.#assertDocument(session);
    return session.getCanvasSize()!;
  }

  resizeCanvas(width: number, height: number): CommandResult {
    return this.#run(() => {
      const current = this.#state.session;
      const candidate = this.#snapshot(current);
      candidate.resize(width, height);
      return this.#boundary(candidate, current.defaultSavePath, this.#state.baseline, `canvas resized to ${candidate.width}x${candidate.height}`);
    });
  }

  getCreationTypes(): readonly string[] { return this.#codec.shapes.getTypes(); }

  getCreationDescription(type: string): CreationDescription {
    return this.#codec.shapes.describe(type);
  }

  getAttributeKind(id: string, attribute: string): AttributeKind {
    const document = this.#snapshot(this.#state.session);
    const shape = document.findById(id);
    if (!shape) throw new Error(`no such shape: ${id}`);
    return this.#codec.shapes.attributeKind(shape.type, attribute);
  }

  getDocument(): CanvasView {
    return this.#canvas(this.#snapshot(this.#state.session));
  }

  #canvas(document: SvgDocument): CanvasView {
    return Object.freeze({ width: document.width, height: document.height, preserved: document.getPreservedAttributes(),
      children: Object.freeze(document.roots.map(node => this.#project(node))) });
  }

  getTreeView(id?: string): TreeView {
    const { session, baseline } = this.#state;
    const current = this.#canvas(this.#snapshot(session));
    let roots = current.children;
    if (id !== undefined) {
      const find = (nodes: readonly ShapeView[]): ShapeView | undefined => {
        for (const node of nodes) {
          const result = node.id === id ? node : find(node.children);
          if (result) return result;
        }
        return undefined;
      };
      const node = find(roots);
      if (!node) throw new Error(`no such shape: ${id}`);
      roots = Object.freeze([node]);
    }
    return Object.freeze({ width: current.width, height: current.height, subtree: id !== undefined,
      roots, context: Object.freeze({ current, baseline }) });
  }

  getShapeView(id: string): ReadonlyShapeView {
    const document = this.#snapshot(this.#state.session);
    const shape = document.findById(id);
    if (!shape) throw new Error(`no such shape: ${id}`);
    return this.#project(shape, document.parentOf(id));
  }

  #project(shape: Shape, parent?: Shape): ReadonlyShapeView {
    const display = (node: Shape) => this.#codec.shapes.provider(node.type).displayType;
    return Object.freeze({ id: shape.id, type: shape.type, parentId: parent?.id,
      ...(parent ? { parentDisplayType: display(parent) } : {}),
      displayType: display(shape), isContainer: shape instanceof ContainerShape,
      preserved: shape.getPreservedAttributes(), attributes: Object.freeze({ ...shape.getAttributes() }),
      children: Object.freeze(shape.children.map(child => this.#project(child, shape))) });
  }

  execute(command: EditCommand): CommandResult {
    return this.#run(() => {
      const { session: current, history: previous } = this.#state;
      const candidate = this.#snapshot(current);
      // Copy the result value as well: a custom Command may retain its result.
      const output = command instanceof Command
        ? command.execute(candidate, {
          shapes: this.#codec.shapes, handlers: this.registry.all('attributes'),
          view: shape => this.#project(shape, candidate.parentOf(shape.id)),
        })
        : synchronous(command.execute(Object.freeze({ findById: (id: string) => candidate.findById(id) })));
      const result = new CommandResult(output.summary);
      const history = previous.recordEdit(this.#snapshot(current));
      const session = new EditorSession(candidate, current.defaultSavePath);
      // All execution, cloning, result creation and history preparation succeeded.
      // Publishing one private reference performs no domain work or user callback.
      this.#publish(Object.freeze({ session, history, baseline: this.#state.baseline }));
      return result;
    });
  }

  undo(): CommandResult { return this.#restore(true); }
  redo(): CommandResult { return this.#restore(false); }

  #restore(undo: boolean): CommandResult {
    return this.#run(() => {
      const current = this.#state;
      this.#assertDocument(current.session);
      if (undo) current.history.assertUndoAllowed();
      else current.history.assertRedoAllowed();
      const snapshot = this.#snapshot(current.session);
      const transition = undo ? current.history.prepareUndo(snapshot) : current.history.prepareRedo(snapshot);
      const session = new EditorSession(transition.document, current.session.defaultSavePath);
      const result = new CommandResult(undo ? 'undo completed' : 'redo completed');
      this.#publish(Object.freeze({ session, history: transition.history, baseline: current.baseline }));
      return result;
    });
  }

  #prepareBoundary(document: SvgDocument, defaultSavePath: string | undefined, baseline: CanvasView | undefined): EditorState {
    const session = new EditorSession(document, defaultSavePath);
    const history = this.#state.history.resetBoundary();
    return Object.freeze({ session, history, baseline });
  }

  #boundary(document: SvgDocument, defaultSavePath: string | undefined, baseline: CanvasView | undefined, summary: string): CommandResult {
    const next = this.#prepareBoundary(document, defaultSavePath, baseline);
    const result = new CommandResult(summary);
    this.#publish(next);
    return result;
  }

  #publish(next: EditorState): void {
    // The complete state object already exists. Only a private reference is set;
    // no allocation, cloning, callback, output or filesystem work occurs here.
    this.#state = next;
  }

  #assertDocument(session: EditorSession): void {
    if (!session.hasDocument) throw new Error("no document. use 'init' or 'read' first");
  }

  #snapshot(session: EditorSession): SvgDocument {
    this.#assertDocument(session);
    return session.getDocumentSnapshot()!;
  }

  #run<T>(action: () => T): T {
    if (this.#busy) throw new Error('editor operation already in progress');
    this.#busy = true;
    try {
      return action();
    } finally {
      this.#busy = false;
    }
  }
}
