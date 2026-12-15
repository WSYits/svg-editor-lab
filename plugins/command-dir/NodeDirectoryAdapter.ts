import { readdirSync } from 'node:fs';
import type { DirectoryEntry, DirectoryReader } from './DirectoryReader.js';

export class NodeDirectoryAdapter implements DirectoryReader {
  list(path: string): readonly DirectoryEntry[] {
    return readdirSync(path, { withFileTypes: true }).map(entry => ({
      name: entry.name,
      kind: entry.isDirectory() ? 'directory' : entry.isFile() ? 'file' : 'other',
    }));
  }
}
