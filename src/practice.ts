/** Calendar days follow the visitor's local civil time. Ceremonies use fixed UTC offsets. */
export function localDate(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export type PracticeDay = {
  bows: number;
  beads: number;
  cycles: number;
  sessions: number;
  seconds: number;
  laps: number;
};
const emptyDay = (): PracticeDay => ({ bows: 0, beads: 0, cycles: 0, sessions: 0, seconds: 0, laps: 0 });
const prefix = 'sansa-practice-v2/';
const session = globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2);
const memory = new Map<string, PracticeDay>();
let revision = 0;
const subscribers = new Set<() => void>();
function notifyJournal() {
  revision++;
  subscribers.forEach((fn) => fn());
}
export const journalRevision = () => revision;
export function listenJournal(fn: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith(prefix) || event.key === null) notifyJournal();
  };
  subscribers.add(fn);
  window.addEventListener('storage', onStorage);
  return () => {
    subscribers.delete(fn);
    window.removeEventListener('storage', onStorage);
  };
}

function decode(raw: string | null): PracticeDay {
  const day = emptyDay();
  try {
    const input = JSON.parse(raw || '{}');
    for (const key of Object.keys(day) as (keyof PracticeDay)[])
      if (Number.isSafeInteger(input?.[key]) && input[key] >= 0) day[key] = input[key];
  } catch {
    /* A malformed or old entry has no usable counters. */
  }
  return day;
}

export function recordPractice(delta: Partial<PracticeDay>, day = localDate()) {
  // Each open page owns its own entry. Two tabs can never overwrite each other's totals.
  const key = prefix + day + '/' + session;
  const entry = memory.get(key) ?? emptyDay();
  for (const name of Object.keys(delta) as (keyof PracticeDay)[]) {
    const n = delta[name]!;
    if (Number.isSafeInteger(n) && n > 0) entry[name] += n;
  }
  memory.set(key, entry);
  try {
    localStorage.setItem(key, JSON.stringify(entry));
  } catch {
    /* Keep the in-memory journal. */
  }
  notifyJournal();
}

export function readJournal() {
  const entries = new Map(memory);
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix) && !entries.has(key)) entries.set(key, decode(localStorage.getItem(key)));
    }
  } catch {
    /* Private browsing can disable storage. */
  }
  const days: Record<string, PracticeDay> = {};
  const total = emptyDay();
  for (const [key, value] of entries) {
    const date = key.slice(prefix.length).split('/')[0];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const day = (days[date] ??= emptyDay());
    for (const field of Object.keys(total) as (keyof PracticeDay)[]) {
      day[field] += value[field];
      total[field] += value[field];
    }
  }
  return { days, total };
}

export const CEREMONY_MINUTES = 10;
const dayMs = 86400000;
export function ceremonyTimes(additionalICT = '') {
  // 05:00 and 18:00 KST occur at 20:00 and 09:00 UTC.
  const times = new Set([1200, 540]);
  for (const time of additionalICT.split(',').map((s) => s.trim())) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) continue;
    const [h, m] = time.split(':').map(Number);
    times.add(((h - 7) * 60 + m + 1440) % 1440);
  }
  return [...times].sort((a, b) => a - b);
}

export function ceremonyAt(now: number, times = ceremonyTimes()) {
  const midnight = Math.floor(now / dayMs) * dayMs;
  const anchors = [-dayMs, 0, dayMs].flatMap((offset) => times.map((m) => midnight + offset + m * 60000));
  const next = anchors.find((t) => t > now)!;
  const previous = anchors.filter((t) => t <= now).at(-1)!;
  return { active: now - previous < CEREMONY_MINUTES * 60000, start: previous, next };
}

export class PagodaWalk {
  private angle: number | null = null;
  private swept = 0;
  constructor(private ring: { x: number; z: number; radius: number }) {}
  reset() {
    this.angle = null;
    this.swept = 0;
  }
  update(x: number, z: number) {
    const dx = x - this.ring.x,
      dz = z - this.ring.z;
    if (Math.abs(Math.hypot(dx, dz) - this.ring.radius) > 1.8) {
      this.reset();
      return false;
    }
    const next = Math.atan2(dz, dx);
    if (this.angle !== null) {
      const diff = Math.atan2(Math.sin(next - this.angle), Math.cos(next - this.angle));
      this.swept = Math.abs(diff) > 0.4 ? 0 : Math.max(0, this.swept + diff);
    }
    this.angle = next;
    if (this.swept + 1e-7 < Math.PI * 2) return false;
    this.swept = Math.max(0, this.swept - Math.PI * 2);
    return true;
  }
}
