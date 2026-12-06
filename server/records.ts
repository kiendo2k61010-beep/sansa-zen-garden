import { openRecordDatabase, type DatabaseRow } from './record-database.ts';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import {
  RECORD_COLORS,
  RECORD_TEXT_LIMIT,
  SLOT_COUNT,
  type RecordDraft,
  type SharedRecord,
} from '../shared/records.ts';
import type { RoomSpec } from '../shared/world.ts';

export function storageConfig() {
  const url = process.env.RECORDS_DATABASE_URL;
  if (url) {
    if (process.env.RENDER && !/^(libsql|https):\/\//.test(url))
      throw new Error('Render requires a remote libSQL database for shared records.');
    return { recordsUrl: url, recordsToken: process.env.RECORDS_AUTH_TOKEN };
  }
  if (process.env.RENDER || process.env.NODE_ENV === 'production') return { recordsUrl: null };
  mkdirSync('.runtime', { recursive: true });
  return { recordsUrl: 'file:.runtime/garden.db' };
}

const schema = [
  `CREATE TABLE IF NOT EXISTS garden_records (
    id TEXT PRIMARY KEY, scope TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('wish','reflection')),
    slot INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 23), color TEXT NOT NULL,
    form TEXT NOT NULL CHECK (form IN ('tile','lantern')), text TEXT NOT NULL,
    owner_hash TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    hidden INTEGER NOT NULL DEFAULT 0)`,
  'CREATE UNIQUE INDEX IF NOT EXISTS garden_placement ON garden_records(scope,kind,slot) WHERE hidden=0',
  `CREATE TABLE IF NOT EXISTS garden_reports (
    record_id TEXT NOT NULL REFERENCES garden_records(id) ON DELETE CASCADE,
    reporter_hash TEXT NOT NULL, reported_at INTEGER NOT NULL,
    PRIMARY KEY(record_id,reporter_hash))`,
  `CREATE TABLE IF NOT EXISTS garden_private_rooms (
    room TEXT NOT NULL, instance INTEGER NOT NULL, region TEXT NOT NULL, invite_hash TEXT NOT NULL,
    PRIMARY KEY(room,instance,region))`,
];

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export class RecordError extends Error {}
export const unavailable = 'Sổ lưu bút chưa được kết nối. Quản trị viên cần cấu hình RECORDS_DATABASE_URL.';
function recordText(value: unknown) {
  if (typeof value !== 'string' || value.length > RECORD_TEXT_LIMIT.reflection * 4) return '';
  const text = value
    .normalize('NFC')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001f\u007f<>\u202a-\u202e\u2066-\u2069]/g, '')
    .trim();
  return [...text].length <= RECORD_TEXT_LIMIT.reflection ? text : '';
}
const asRecord = (row: DatabaseRow, owner: string): SharedRecord => ({
  id: String(row.id),
  kind: row.kind as SharedRecord['kind'],
  slot: Number(row.slot),
  form: row.form as SharedRecord['form'],
  color: row.color as SharedRecord['color'],
  text: String(row.text),
  createdAt: Number(row.created_at),
  updatedAt: Number(row.updated_at),
  owned: row.owner_hash === owner,
});

export class RecordStore {
  private db: ReturnType<typeof openRecordDatabase>;
  constructor(url: string, authToken?: string) {
    this.db = openRecordDatabase(url, authToken);
  }
  async migrate() {
    await this.db.execute('CREATE TABLE IF NOT EXISTS garden_migrations (version INTEGER PRIMARY KEY)');
    const version = Number(
      (await this.db.execute('SELECT MAX(version) AS version FROM garden_migrations')).rows[0].version ?? 0,
    );
    if (version > 1) throw new Error('Unsupported garden database schema');
    if (version === 0)
      await this.db.batch(
        [...schema, 'INSERT OR IGNORE INTO garden_migrations(version) VALUES (1)'],
        'write',
      );
  }
  async privateRooms() {
    const result = await this.db.execute(
      'SELECT room, instance, region, invite_hash FROM garden_private_rooms',
    );
    return result.rows.map((row) => ({
      spec: { room: String(row.room), instance: Number(row.instance), region: String(row.region) },
      inviteHash: String(row.invite_hash),
    }));
  }
  async saveRoom(spec: RoomSpec, inviteHash: string) {
    await this.db.execute({
      sql: 'INSERT INTO garden_private_rooms VALUES(?,?,?,?)',
      args: [spec.room, spec.instance, spec.region, inviteHash],
    });
  }
  async list(scope: string, owner: string) {
    const result = await this.db.execute({
      sql: 'SELECT * FROM garden_records WHERE scope=? AND hidden=0 ORDER BY kind,slot',
      args: [scope],
    });
    return result.rows.map((row) => asRecord(row, owner));
  }
  async reports() {
    const { rows } = await this.db.execute(`SELECT r.id, r.kind, r.text, COUNT(*) AS reports,
      MIN(f.reported_at) AS oldest FROM garden_records r JOIN garden_reports f ON f.record_id=r.id
      WHERE r.hidden=0 GROUP BY r.id ORDER BY oldest LIMIT 100`);
    return rows;
  }
  async moderate(id: string, hide: boolean) {
    const result = await this.db.batch(
      [
        {
          sql: 'SELECT scope FROM garden_records WHERE id=? AND EXISTS(SELECT 1 FROM garden_reports WHERE record_id=?)',
          args: [id, id],
        },
        {
          sql: 'UPDATE garden_records SET hidden=? WHERE id=? AND EXISTS(SELECT 1 FROM garden_reports WHERE record_id=?)',
          args: [hide ? 1 : 0, id, id],
        },
        { sql: 'DELETE FROM garden_reports WHERE record_id=?', args: [id] },
      ],
      'write',
    );
    return result[0].rows[0]?.scope as string | undefined;
  }
  async mutate(op: string, scope: string, owner: string, data: Record<string, unknown>) {
    const now = Date.now();
    if (op !== 'create' && (typeof data.id !== 'string' || !/^[0-9a-f-]{36}$/.test(data.id)))
      throw new RecordError('Mã lưu bút không hợp lệ.');
    const id = op === 'create' ? randomUUID() : String(data.id);
    if (op === 'report') {
      const result = await this.db.execute({
        sql: `INSERT INTO garden_reports(record_id,reporter_hash,reported_at)
        SELECT id,?,? FROM garden_records WHERE scope=? AND id=? AND hidden=0 AND owner_hash<>?
        ON CONFLICT(record_id,reporter_hash) DO NOTHING`,
        args: [owner, now, scope, id, owner],
      });
      if (!result.rowsAffected) throw new RecordError('Bài đã được báo cáo hoặc không thể báo cáo.');
      return;
    }
    if (op === 'delete') {
      const [result] = await this.db.batch(
        [
          {
            sql: 'DELETE FROM garden_records WHERE scope=? AND id=? AND owner_hash=?',
            args: [scope, id, owner],
          },
          {
            sql: 'DELETE FROM garden_reports WHERE record_id=? AND NOT EXISTS(SELECT 1 FROM garden_records WHERE id=?)',
            args: [id, id],
          },
        ],
        'write',
      );
      if (!result.rowsAffected) throw new RecordError('Bạn chỉ có thể xóa lưu bút của mình.');
      return;
    }
    const text = recordText(data.text),
      color = data.color as RecordDraft['color'];
    if (
      !text ||
      !RECORD_COLORS.includes(color) ||
      (data.form !== undefined && data.form !== 'tile' && data.form !== 'lantern')
    )
      throw new RecordError('Chọn màu và nhập lời nguyện tối đa 40 ký tự hoặc suy ngẫm tối đa 80 ký tự.');
    if (op === 'edit') {
      const result = await this.db.execute({
        sql: `UPDATE garden_records SET text=?,color=?,form=CASE WHEN kind='wish' THEN 'lantern' ELSE COALESCE(?,form) END,updated_at=?
          WHERE scope=? AND id=? AND owner_hash=? AND hidden=0 AND length(?) <= CASE kind WHEN 'wish' THEN ? ELSE ? END`,
        args: [
          text,
          color,
          (data.form as string) ?? null,
          now,
          scope,
          id,
          owner,
          text,
          RECORD_TEXT_LIMIT.wish,
          RECORD_TEXT_LIMIT.reflection,
        ],
      });
      if (!result.rowsAffected)
        throw new RecordError('Kiểm tra quyền sở hữu và độ dài lời nguyện (40) hoặc suy ngẫm (80).');
      return;
    }
    if (
      (data.kind !== 'wish' && data.kind !== 'reflection') ||
      !Number.isInteger(data.slot) ||
      Number(data.slot) < 0 ||
      Number(data.slot) >= SLOT_COUNT
    )
      throw new RecordError('Vị trí đặt lưu bút không hợp lệ.');
    const form = data.kind === 'wish' ? 'lantern' : ((data.form as string) ?? 'tile');
    if ([...text].length > RECORD_TEXT_LIMIT[data.kind])
      throw new RecordError(`Nội dung tối đa ${RECORD_TEXT_LIMIT[data.kind]} ký tự.`);
    const result = await this.db.execute({
      sql: `INSERT INTO garden_records(id,scope,kind,slot,color,form,text,owner_hash,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`,
      args: [id, scope, data.kind, Number(data.slot), color, form, text, owner, now, now],
    });
    if (!result.rowsAffected) throw new RecordError('Vị trí này đã có người chọn. Hãy chọn vị trí khác.');
  }
  close() {
    this.db.close();
  }
}
