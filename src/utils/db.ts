import Dexie, { type Table } from 'dexie';
import { PTATFile, PTATRow } from '../types/ptat.types';

// Extended PTATRow for database storage (includes id)
export interface StoredPTATRow extends PTATRow {
  id?: number;
}

class PTATDatabase extends Dexie {
  files!: Table<PTATFile, number>;
  rows!: Table<StoredPTATRow, number>;

  constructor() {
    super('PTATAnalyzer');

    this.version(1).stores({
      files: '++id, name, uploadedAt',
      rows: '++id, fileName, time'
    });
  }
}

export const db = new PTATDatabase();

// Database operations
export async function clearAllData(): Promise<void> {
  await db.transaction('rw', [db.files, db.rows], async () => {
    await db.files.clear();
    await db.rows.clear();
  });
}

export async function saveFileMetadata(file: PTATFile): Promise<number> {
  return await db.files.add(file);
}

export async function saveRows(rows: PTATRow[]): Promise<void> {
  await db.rows.bulkAdd(rows as StoredPTATRow[]);
}

export async function getAllFileNames(): Promise<string[]> {
  const files = await db.files.toArray();
  return files.map(f => f.name);
}

export async function getRowsByFileNames(fileNames: string[]): Promise<PTATRow[]> {
  if (fileNames.length === 0) {
    return [];
  }
  return await db.rows
    .where('fileName')
    .anyOf(fileNames)
    .toArray();
}

export async function getAllRows(): Promise<PTATRow[]> {
  return await db.rows.toArray();
}

export async function getRowCount(): Promise<number> {
  return await db.rows.count();
}

export async function getFileCount(): Promise<number> {
  return await db.files.count();
}

export async function deleteFile(fileName: string): Promise<void> {
  await db.transaction('rw', [db.files, db.rows], async () => {
    await db.files.where('name').equals(fileName).delete();
    await db.rows.where('fileName').equals(fileName).delete();
  });
}

export async function hasData(): Promise<boolean> {
  const count = await db.files.count();
  return count > 0;
}
