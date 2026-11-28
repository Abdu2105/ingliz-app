/** IndexedDB with versioned migrations. Each released schema change appends a migration; none is ever edited. */
import { openDB, type IDBPDatabase, type IDBPTransaction } from 'idb';

export const DB_NAME = 'inglizcha';

// The schema is loosely typed on purpose: migrations must handle records from older versions.
export type AppDb = IDBPDatabase<unknown>;
export type UpgradeTx = IDBPTransaction<unknown, string[], 'versionchange'>;

export interface Migration {
  version: number;
  migrate(db: AppDb, tx: UpgradeTx): void | Promise<void>;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    migrate(db) {
      db.createObjectStore('kv');
      db.createObjectStore('cards', { keyPath: 'key' });
      db.createObjectStore('lessons', { keyPath: 'id' });
      db.createObjectStore('units', { keyPath: 'id' });
      db.createObjectStore('days', { keyPath: 'day' });
    },
  },
];

export const DB_VERSION = Math.max(...MIGRATIONS.map((m) => m.version));

export async function openAppDb(name = DB_NAME, migrations: Migration[] = MIGRATIONS): Promise<AppDb> {
  const sorted = [...migrations].sort((a, b) => a.version - b.version);
  const version = sorted[sorted.length - 1]!.version;
  return openDB(name, version, {
    async upgrade(db, oldVersion, _newVersion, tx) {
      for (const m of sorted) {
        if (m.version > oldVersion) await m.migrate(db, tx as unknown as UpgradeTx);
      }
    },
  });
}
