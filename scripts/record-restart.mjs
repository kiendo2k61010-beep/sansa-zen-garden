import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { io } from 'socket.io-client';

// Run after npm run build. Each boot uses a separate production Node process.
const dir = await mkdtemp(join(tmpdir(), 'sansa-restart-'));
const testEndpoint = process.env.TEST_SQLD_URL;
if (testEndpoint && !/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(testEndpoint))
  throw new Error('TEST_SQLD_URL must point to a disposable loopback sqld service.');
const database = testEndpoint ?? pathToFileURL(join(dir, 'records.db')).href;
const owner = '1'.repeat(64),
  room = { room: 'restart-' + randomUUID().slice(0, 12), instance: 0, region: 'apac' };
let server, socket;
async function start(recordsUrl) {
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: '0',
    RENDER: '',
    RECORDS_DATABASE_URL: recordsUrl,
    RECORDS_AUTH_TOKEN: '',
    RECORDS_MODERATOR_TOKEN: '',
  };
  server = spawn(process.execPath, ['dist-server/index.mjs'], {
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  });
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server startup timed out')), 15000);
    const lines = createInterface({ input: server.stdout });
    lines.on('line', (line) => {
      if (!line.startsWith('{')) return;
      const log = JSON.parse(line);
      if (log.event === 'server_started') {
        clearTimeout(timer);
        resolve('http://127.0.0.1:' + log.port);
      }
    });
    server.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error('Server exited: ' + code));
    });
    server.once('error', reject);
  });
  socket = io(url, { autoConnect: false, transports: ['websocket'], reconnection: false });
  await new Promise((resolve, reject) =>
    socket.once('connect', resolve).once('connect_error', reject).connect(),
  );
  assert.ok((await req('join', room)).ok);
  return (await fetch(url + '/api/health')).json();
}
const req = (op, data) => socket.timeout(4000).emitWithAck(op, data);
async function stop() {
  socket?.disconnect();
  socket = undefined;
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  const exited = once(server, 'exit');
  server.kill('SIGTERM');
  await exited;
  server = undefined;
}
try {
  assert.equal((await start(database)).sharedRecords, 'ready');
  assert.ok((await req('travel', { landmark: 'wishes' })).ok);
  assert.ok(
    (await req('records:create', { owner, kind: 'wish', text: 'Bình an', color: 'amber', slot: 2 })).ok,
  );
  const before = (await req('records:list', { owner })).records;
  assert.equal(before.length, 1);
  await stop();
  assert.equal((await start(database)).sharedRecords, 'ready');
  const after = (await req('records:list', { owner })).records;
  assert.deepEqual(after, before);
  assert.ok(after[0].owned);
  assert.ok((await req('records:delete', { owner, id: after[0].id })).ok);
  await stop();
  assert.equal((await start('')).sharedRecords, 'unconfigured');
  assert.equal((await req('records:list', { owner })).ok, false);
  assert.ok((await req('action', { action: 'greet' })).ok);
  console.log(
    'PASS: compiled production server restarted, restored durable record and ownership, and joined visitors with storage unconfigured.',
  );
} finally {
  await stop();
  await rm(dir, { force: true, recursive: true });
}
