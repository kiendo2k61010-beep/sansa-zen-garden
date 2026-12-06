import type { TempleNetwork } from './network';
import type { RecordDraft, RecordEdits, SharedRecord } from '../shared/records';

const tokenKey = 'sansa.records.owner.v1';
function ownershipToken() {
  let token: string | null;
  try {
    token = localStorage.getItem(tokenKey);
    if (!token || !/^[0-9a-f]{64}$/.test(token)) {
      token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('');
      localStorage.setItem(tokenKey, token);
    }
  } catch {
    throw new Error('Hãy cho phép lưu trữ trên thiết bị để giữ quyền sở hữu lưu bút.');
  }
  return token;
}
export function recordClient(network: TempleNetwork) {
  async function request(op: string, payload = {}) {
    const result = await network.request('records:' + op, { ...payload, owner: ownershipToken() });
    if (!result.ok) throw new Error(result.error || 'Chưa thể tải lưu bút.');
    return result as typeof result & { records: SharedRecord[] };
  }
  return {
    list: async () => (await request('list')).records,
    create: async (draft: RecordDraft) => {
      await request('create', draft);
    },
    edit: async (id: string, edits: RecordEdits) => {
      await request('edit', { ...edits, id });
    },
    remove: async (id: string) => {
      await request('delete', { id });
    },
    report: async (id: string) => {
      await request('report', { id });
    },
  };
}
