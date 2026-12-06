import assert from 'node:assert/strict';
import { cpus } from 'node:os';
import { io, type Socket } from 'socket.io-client';
import { createTempleServer } from '../server/app.ts';
import { walkable, type Ack } from '../shared/world.ts';

// Run with node --import tsx scripts/room-load.ts. All traffic stays on loopback.
const count = Number(process.env.LOAD_VISITORS ?? 100),
  ticks = Number(process.env.LOAD_SECONDS ?? 15) * 10,
  cadence = 100;
assert.ok(Number.isInteger(count) && count >= 1 && count <= 100 && Number.isInteger(ticks) && ticks >= 10);
const room = { room: 'load', instance: 0, region: 'local' };
const server = createTempleServer({ capacity: count });
const url = 'http://127.0.0.1:' + (await server.listen());
const clients: Socket[] = [];
let bytes = 0,
  frames = 0,
  poses = 0;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
try {
  const visitors = await Promise.all(
    Array.from({ length: count }, async () => {
      const socket = io(url, {
        forceNew: true,
        autoConnect: false,
        transports: ['websocket'],
        reconnection: false,
      });
      clients.push(socket);
      await new Promise<void>((resolve, reject) =>
        socket.once('connect', resolve).once('connect_error', reject).connect(),
      );
      socket.onAny((event, payload) => {
        if (event === 'snapshot:full' || event === 'snapshot:delta') {
          bytes += Buffer.byteLength(JSON.stringify([event, payload]));
          frames++;
        }
      });
      const ack: Ack = await socket.timeout(5000).emitWithAck('join', { ...room, snapshotDelta: true });
      assert.ok(ack.ok, ack.error);
      const pose = ack.snapshot!.players.find((p) => p.id === socket.id)!;
      return { socket, pose, base: pose.x };
    }),
  );
  await wait(250);
  bytes = 0;
  frames = 0;
  const memorySamples = [process.memoryUsage().rss],
    start = performance.now();
  const latency: number[] = [];
  for (let i = 0; i < ticks; i++) {
    await Promise.all(
      visitors.map(async ({ socket, pose, base }, j) => {
        const stepStart = performance.now();
        const offset = Math.sin(i * 0.18) * 0.4,
          nextX = walkable(base + offset, pose.z) ? base + offset : base;
        const ack: Ack = await socket
          .timeout(4000)
          .emitWithAck('pose', { x: nextX, z: pose.z, rotation: (j + i) / 20, action: 'walk' });
        assert.ok(ack.ok, ack.error);
        poses++;
        latency.push(performance.now() - stepStart);
      }),
    );
    await wait(Math.max(0, start + (i + 1) * cadence - performance.now()));
    if ((i + 1) % 600 === 0) memorySamples.push(process.memoryUsage().rss);
  }
  const elapsed = (performance.now() - start) / 1000;
  const health = await (await fetch(url + '/api/health')).json();
  assert.equal(health.players, count);
  latency.sort((a, b) => a - b);
  console.log(
    JSON.stringify(
      {
        cpu: cpus()[0].model,
        node: process.version,
        platform: process.platform,
        roomVisitors: count,
        seconds: +elapsed.toFixed(2),
        acceptedPoses: poses,
        rejectedPoses: health.counters.rejectedPoses,
        p95AckMs: +latency[Math.floor(latency.length * 0.95)].toFixed(1),
        snapshotPackets: frames,
        snapshotJsonKiBPerVisitorSecond: +(bytes / 1024 / elapsed / count).toFixed(2),
        combinedClientAndServerRssMiB: [...memorySamples, process.memoryUsage().rss].map((n) =>
          Math.round(n / 1024 / 1024),
        ),
      },
      null,
      2,
    ),
  );
} finally {
  clients.forEach((s) => s.disconnect());
  await server.close();
}
