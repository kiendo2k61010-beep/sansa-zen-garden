import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { io } from 'socket.io-client';
import { createTempleServer } from '../server/app.ts';
import { INTERACTION_POINTS, roomKey, walkable, LANDMARKS, type Ack } from '../shared/world.ts';
import type { SharedRecord } from '../shared/records.ts';

const room = { room: 'an-nhien', region: 'apac', instance: 0 };
const a = 'a'.repeat(64),
  b = 'b'.repeat(64);
async function visitor(url: string) {
  const socket = io(url, {
    autoConnect: false,
    forceNew: true,
    transports: ['websocket'],
    reconnection: false,
  });
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', resolve).once('connect_error', reject).connect();
  });
  const request = (event: string, payload: unknown = {}) =>
    socket.timeout(4000).emitWithAck(event, payload) as Promise<Ack & { records: SharedRecord[] }>;
  return { socket, request, close: () => socket.disconnect() };
}
test('shared placements survive restart with ownership, room access, atomic slot claims and moderation', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sansa-records-'));
  const opts = { recordsUrl: pathToFileURL(join(dir, 'garden.db')).href, moderatorToken: 'q'.repeat(48) };
  let server = createTempleServer(opts);
  let url = 'http://127.0.0.1:' + (await server.listen());
  const wish = { owner: a, kind: 'wish', slot: 3, form: 'lantern', color: 'amber', text: '<b>Bình an</b>' };
  const reflection = { ...wish, kind: 'reflection', slot: 9, form: 'tile' };
  let people = await Promise.all([visitor(url), visitor(url)]);
  try {
    const invite = (
      await people[0].request('create-room', { ...room, room: 'private-records', visibility: 'private' })
    ).room!;
    for (const p of people) assert.ok((await p.request('join', invite)).ok);
    assert.equal(
      (await people[0].request('records:create', wish)).ok,
      false,
      'placement requires visiting the garden',
    );
    for (const p of people) assert.ok((await p.request('travel', { landmark: 'wishes' })).ok);
    const claims = await Promise.all(
      people.map((p, i) => p.request('records:create', { ...wish, owner: i ? b : a })),
    );
    assert.equal(claims.filter((r) => r.ok).length, 1);
    const owns = claims[0].ok ? a : b,
      stranger = owns === a ? b : a;
    assert.ok((await people[0].request('travel', { landmark: 'reflection' })).ok);
    assert.ok((await people[0].request('records:create', reflection)).ok);
    people.forEach((p) => p.close());
    await server.close();
    server = createTempleServer(opts);
    url = 'http://127.0.0.1:' + (await server.listen());
    people = await Promise.all([visitor(url), visitor(url)]);
    const [one, two] = people;
    assert.equal((await two.request('join', { ...invite, invite: undefined })).ok, false);
    assert.ok((await two.request('join', room)).ok);
    assert.deepEqual((await two.request('records:list', { owner: stranger })).records, []);
    assert.ok((await one.request('join', invite)).ok);
    assert.ok((await two.request('join', invite)).ok);
    const { records } = await one.request('records:list', { owner: owns });
    assert.equal(records.length, 2);
    const item = records.find((r) => r.kind === 'wish')!;
    assert.equal(item.owned, true);
    assert.equal(item.text, 'Bình an');
    assert.ok(!JSON.stringify(records).includes(owns));
    assert.equal(
      (await two.request('records:edit', { id: item.id, owner: stranger, text: 'Sai', color: 'amber' })).ok,
      false,
    );
    assert.equal((await two.request('records:delete', { id: item.id, owner: stranger })).ok, false);
    assert.equal(
      (await one.request('records:edit', { id: item.id, owner: owns, text: '🪷'.repeat(41), color: 'amber' }))
        .ok,
      false,
    );
    assert.ok(
      (await one.request('records:edit', { id: item.id, owner: owns, text: '🪷'.repeat(40), color: 'amber' }))
        .ok,
    );
    assert.ok(
      (await one.request('records:edit', { id: item.id, owner: owns, text: 'Ngày mới', color: 'jade' })).ok,
    );
    assert.ok((await two.request('records:report', { id: item.id, owner: stranger })).ok);
    assert.equal((await two.request('records:report', { id: item.id, owner: stranger })).ok, false);
    const mod = (operation: string, token: string) =>
      fetch(url + '/api/moderation', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ operation, id: item.id }),
      });
    assert.equal((await mod('list', 'wrong')).status, 403);
    assert.equal((await (await mod('list', opts.moderatorToken)).json()).reports[0].text, 'Ngày mới');
    assert.equal((await mod('hide', opts.moderatorToken)).status, 200);
    const visible = (await one.request('records:list', { owner: a })).records;
    assert.equal(visible.length, 1);
    assert.ok(
      (
        await one.request('records:edit', {
          id: visible[0].id,
          owner: a,
          color: 'rose',
          text: 'Một lời mới',
          form: 'lantern',
        })
      ).ok,
    );
    assert.equal((await one.request('records:list', { owner: a })).records[0].form, 'lantern');
    assert.ok((await one.request('records:delete', { id: visible[0].id, owner: a })).ok);
    assert.equal((await one.request('records:list', { owner: a })).records.length, 0);
  } finally {
    people.forEach((p) => p.close());
    await server.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('accepted travel, rejoin restoration, synchronized moktak, FIFO incense, standing and stage dances', async () => {
  const server = createTempleServer();
  const url = 'http://127.0.0.1:' + (await server.listen());
  const people = await Promise.all([visitor(url), visitor(url)]);
  try {
    const [one, two] = people,
      sessionId = 'restore1234567';
    await one.request('join', { ...room, sessionId });
    await two.request('join', room);
    assert.equal((await one.request('incense:queue')).ok, false);
    assert.equal((await one.request('action', { action: 'dance-step' })).ok, false);
    for (const action of ['rest', 'idle']) assert.ok((await one.request('action', { action })).ok);
    const strike = new Promise<number>((resolve) => two.socket.once('moktak', (data) => resolve(data.x)));
    const struck = await one.request('action', { action: 'moktak' });
    assert.ok(struck.ok);
    assert.equal(await strike, struck.snapshot!.players.find((p) => p.id === one.socket.id)!.x);
    assert.equal((await one.request('action', { action: 'moktak' })).ok, false);
    const state = server.rooms.get(roomKey(room))!;
    for (const p of people) Object.assign(state.players.get(p.socket.id!)!, INTERACTION_POINTS.altar);
    const turn = new Promise<void>((resolve) => two.socket.once('incense:turn', () => resolve()));
    assert.ok((await one.request('incense:queue')).ok);
    assert.ok((await two.request('incense:queue')).ok);
    assert.equal(state.players.get(two.socket.id!)!.action, 'idle');
    assert.equal((await one.request('action', { action: 'incense' })).ok, false);
    assert.ok((await one.request('incense:cancel')).ok);
    await turn;
    assert.equal(state.players.get(two.socket.id!)!.action, 'incense');
    const placed = await new Promise<{ playerId: string }>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('incense completion timed out')), 6000);
      one.socket.once('incense:placed', (data) => {
        clearTimeout(timer);
        resolve(data);
      });
    });
    assert.equal(placed.playerId, two.socket.id);
    assert.equal((await one.request('travel', { landmark: 'unknown', x: 0, z: 0 })).ok, false);
    const travelled = await one.request('travel', { landmark: 'moonlight' });
    assert.ok(travelled.ok);
    for (const action of ['dance-sway', 'dance-step'])
      assert.ok((await one.request('action', { action })).ok);
    const departs = new Promise<void>((resolve) =>
      server.io.sockets.sockets.get(one.socket.id!)!.once('disconnect', () => resolve()),
    );
    one.close();
    await departs;
    const back = await visitor(url);
    people.push(back);
    const restored = await back.request('join', { ...room, sessionId });
    const self = restored.snapshot!.players.find((p) => p.id === back.socket.id)!;
    const stage = LANDMARKS.find((l) => l.id === 'moonlight')!;
    assert.equal(self.x, stage.x);
    assert.equal(self.z, stage.z);
    assert.ok(walkable(self.x, self.z));
    assert.equal(self.action, 'idle');
    assert.equal(restored.snapshot!.room.count, 2);
  } finally {
    people.forEach((p) => p.close());
    await server.close();
  }
});
