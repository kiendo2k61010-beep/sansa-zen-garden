import { createClient } from '@libsql/client/web';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';

type Statement = string | { sql: string; args: (string | number | null)[] };
export type DatabaseRow = Record<string, unknown>;
interface Result {
  rows: DatabaseRow[];
  rowsAffected: number;
}
interface Database {
  execute(statement: Statement): Promise<Result>;
  batch(statements: Statement[], mode: 'write'): Promise<Result[]>;
  close(): void;
}
export function openRecordDatabase(url: string, authToken?: string): Database {
  if (!url.startsWith('file:')) return createClient({ url, authToken });
  const path = url.startsWith('file://') ? fileURLToPath(url) : url.slice(5);
  const sqlite = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');
  const db: DatabaseSync = new sqlite.DatabaseSync(path);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON');
  const run = (input: Statement): Result => {
    const { sql, args } = typeof input === 'string' ? { sql: input, args: [] } : input;
    const statement = db.prepare(sql);
    if (/^SELECT\b/i.test(sql.trimStart())) return { rows: statement.all(...args), rowsAffected: 0 };
    return { rows: [], rowsAffected: Number(statement.run(...args).changes) };
  };
  return {
    execute: async (input) => run(input),
    batch: async (inputs) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const results = inputs.map(run);
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => db.close(),
  };
}
