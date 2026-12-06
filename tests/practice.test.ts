import test from 'node:test';
import assert from 'node:assert/strict';
import { ceremonyAt, ceremonyTimes, PagodaWalk, readJournal, recordPractice } from '../src/practice';
import { synthesizeChant } from '../src/chant';

test('reference services start on the correct UTC day at 05:00/18:00 KST, with optional ICT additions', () => {
  const times = ceremonyTimes('03:00,07:15,16:00,23:59,oops,55:00');
  assert.deepEqual(times, [15, 540, 1019, 1200]);
  for (const at of ['2026-12-05T20:00:00Z', '2026-12-06T09:00:00Z', '2026-12-06T00:15:00Z']) {
    const start = Date.parse(at);
    assert.equal(ceremonyAt(start - 1, times).next, start);
    assert.equal(ceremonyAt(start, times).active, true);
    assert.equal(ceremonyAt(start + 599999, times).start, start);
    assert.equal(ceremonyAt(start + 600000, times).active, false);
  }
  assert.equal(ceremonyAt(Date.parse('2026-12-06T23:59:59Z')).next, Date.parse('2026-12-07T09:00:00Z'));
});
test('guided and manual clockwise circuits count once without credit for cuts or reverse loops', () => {
  const ring = new PagodaWalk({ x: 45, z: -38, radius: 7 });
  const at = (angle: number) => ring.update(45 + 7 * Math.cos(angle), -38 + 7 * Math.sin(angle));
  let laps = 0;
  for (let i = 0; i <= 360; i++) if (at((i * Math.PI) / 180)) laps++;
  assert.equal(laps, 1);
  for (let i = 360; i >= 0; i--) if (at((i * Math.PI) / 180)) laps++;
  assert.equal(laps, 1);
  for (let i = 0; i < 180; i++) at((i * Math.PI) / 180);
  assert.equal(ring.update(45, -38), false);
  for (let i = 180; i <= 360; i++) assert.equal(at((i * Math.PI) / 180), false);
});
test('journal aggregates local dates, complete mala cycles and elapsed sessions', () => {
  const before = readJournal().total;
  recordPractice({ bows: 3, beads: 108, cycles: 1, sessions: 1, seconds: 65 }, '2030-01-02');
  recordPractice({ laps: 1 }, '2030-01-03');
  const after = readJournal();
  assert.equal(after.total.bows - before.bows, 3);
  assert.equal(after.total.seconds - before.seconds, 65);
  assert.equal(after.days['2030-01-02'].cycles, 1);
  assert.equal(after.days['2030-01-03'].laps, 1);
});
test('the original synthesized chant produces six voiced syllables with silence between phrases', () => {
  let data: Float32Array = new Float32Array();
  const ctx = {
    createBuffer(_channels: number, count: number, rate: number) {
      data = new Float32Array(count);
      return { getChannelData: () => data, duration: count / rate };
    },
  };
  const buffer = synthesizeChant(ctx as unknown as AudioContext);
  assert.equal(buffer.duration, 8);
  for (const sec of [0.4, 1.6, 2.9, 4, 5.2, 6.4]) {
    const slice = data.slice(Math.floor(sec * 22050), Math.floor((sec + 0.12) * 22050));
    const rms = Math.sqrt(slice.reduce((a, v) => a + v * v, 0) / slice.length);
    assert.ok(rms > 0.01 && rms < 0.9, 'Audible bounded vowel at ' + sec + 's: ' + rms);
  }
  assert.ok(data.slice(7.5 * 22050).every((v) => v === 0));
});
