import { chromium, expect } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const target =
  process.env.PUBLIC_TEST_ORIGIN ||
  JSON.parse((await readFile('.runtime/public-preview.json', 'utf8')).replace(/^\uFEFF/, '')).origin;
const endpoint = new URL(target),
  origin = endpoint.origin;
const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname);
if (endpoint.protocol !== 'https:' && !(loopback && endpoint.protocol === 'http:'))
  throw Error('Use HTTPS for a public preview.');
const artifact = (name) => 'artifacts/' + (loopback ? 'loopback' : 'public') + '-' + name;
await mkdir('artifacts', { recursive: true });
let healthResponse;
let healthError;
for (let attempt = 0; attempt < 8; attempt++) {
  try {
    healthResponse = await fetch(origin + '/api/health', { signal: AbortSignal.timeout(5000) });
    if (healthResponse.ok) break;
    healthError = `HTTP ${healthResponse.status}`;
  } catch (error) {
    healthError = error.message;
  }
  await new Promise((resolve) => setTimeout(resolve, 750));
}
if (!healthResponse?.ok) throw Error(`Preview health unavailable: ${healthError}`);
const health = await healthResponse.json();
const capacity = health.capacityPerRoom;
expect(capacity).toBeGreaterThanOrEqual(2);
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ],
});
const errors = [];
const contexts = [
  await browser.newContext({ viewport: { width: 1440, height: 900 } }),
  await browser.newContext({ viewport: { width: 1440, height: 900 } }),
];
const pages = await Promise.all(contexts.map((c) => c.newPage()));
const snapshots = [null, null],
  websockets = [];
const worldEvents = [[], []];
const frames = [0, 1].map(() => ({ full: 0, delta: 0, motion: 0 }));
const room = 'qa-v2-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
const roomKey = 'apac:' + room + ':0';
function snapshot(i, frame, delta = false) {
  const previous = snapshots[i];
  if (frame?.room?.key !== roomKey || (previous && previous.serverTime > frame.serverTime)) return;
  let players = frame.players;
  if (delta) {
    if (!previous) return;
    const roomPlayers = new Map(previous.players.map((p) => [p.id, p]));
    for (const id of frame.removed) roomPlayers.delete(id);
    for (const player of frame.players) roomPlayers.set(player.id, player);
    for (const [id, x, z, rotation] of frame.motion || []) {
      const p = roomPlayers.get(id);
      if (p) {
        roomPlayers.set(id, { ...p, x, z, rotation });
        frames[i].motion++;
      }
    }
    players = [...roomPlayers.values()];
  }
  snapshots[i] = { ...frame, players, selfId: frame.selfId || previous?.selfId };
}
const networkEvents = [],
  pathSamples = [];
let lastPathSample = 0;
pages.forEach((p, i) => {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  p.on('websocket', (ws) => {
    const wsEndpoint = new URL(ws.url());
    if (wsEndpoint.pathname !== '/socket.io/') return;
    websockets.push(wsEndpoint.origin);
    ws.on('framereceived', ({ payload }) => {
      const raw = payload.toString();
      if (raw.startsWith('42'))
        try {
          const [event, data] = JSON.parse(raw.slice(2));
          if (['snapshot', 'snapshot:full', 'snapshot:delta'].includes(event)) {
            const delta = event === 'snapshot:delta';
            frames[i][delta ? 'delta' : 'full']++;
            snapshot(i, data, delta);
            if (i === 0 && Date.now() - lastPathSample > 900) {
              lastPathSample = Date.now();
              pathSamples.push({
                at: lastPathSample,
                player: snapshots[i]?.players.find((p) => p.id === snapshots[i].selfId),
              });
            }
          }
          if (event === 'correction') networkEvents.push({ client: i, event, data });
          if (event === 'world:event') worldEvents[i].push(data);
        } catch {}
      const acknowledgement = raw.match(/^43\d+(\[.*)/);
      if (acknowledgement) {
        try {
          const [ack] = JSON.parse(acknowledgement[1]);
          if (ack.ok && ack.snapshot) snapshot(i, ack.snapshot);
          if (!ack.ok) networkEvents.push({ client: i, event: 'rejected', ack });
        } catch {}
      }
    });
  });
});
const url = origin + '/?room=' + room + '&instance=0&region=apac';
async function travel(page, id) {
  const map = page.locator('.minimap');
  await map.getByRole('button', { name: 'Mở minimap' }).click();
  await map.getByLabel('Dịch chuyển nhanh').check();
  await map.getByLabel('Địa điểm').selectOption(id);
  await map.getByRole('button', { name: 'Đi đến', exact: true }).click();
  await map.getByRole('button', { name: 'Mở minimap' }).click();
}
const start = Date.now();
try {
  for (let i = 0; i < 2; i++) {
    await pages[i].goto(url, { timeout: 60000 });
    await expect(pages[i].getByLabel('Tên hiển thị', { exact: true })).toBeVisible({ timeout: 60000 });
    await pages[i].getByLabel('Tên hiển thị', { exact: true }).fill(i ? 'Liên QA' : 'DCK QA');
    if (i) await pages[i].getByRole('button', { name: /^Liên Áo sen/ }).click();
    await pages[i].getByRole('button', { name: 'Bước vào sân chùa' }).click();
    await expect(pages[i].locator('.onboarding')).toHaveCount(0, { timeout: 20000 });
    await expect(pages[i].getByRole('button', { name: 'Trò chuyện', exact: true })).toHaveCount(0);
  }
  for (const p of pages) await expect(p.locator('.room-count')).toHaveText('2 / ' + capacity);
  await expect.poll(() => snapshots[1]?.players.length).toBe(2);
  console.log('Two independent clients joined ' + origin);
  await pages[0].bringToFront();
  await pages[0].waitForTimeout(1500);
  const initial = snapshots[1].players.find((p) => p.name === 'DCK QA');
  expect(initial.avatar).toBe('dck');
  expect(snapshots[1].players.find((p) => p.name === 'Liên QA').avatar).toBe('lotus');
  await pages[0].keyboard.down('KeyA');
  await pages[0].waitForTimeout(850);
  await pages[0].keyboard.up('KeyA');
  await expect
    .poll(() => {
      const p = snapshots[1]?.players.find((p) => p.name === 'DCK QA');
      return p ? Math.hypot(p.x - initial.x, p.z - initial.z) : 0;
    })
    .toBeGreaterThan(1);
  await pages[0].getByRole('button', { name: 'Chắp tay', exact: true }).click();
  await expect.poll(() => snapshots[1]?.players.find((p) => p.name === 'DCK QA')?.action).toBe('greet');
  await pages[0].waitForTimeout(2400);
  await pages[0].getByRole('button', { name: 'Ngồi thiền', exact: true }).click();
  console.log('Movement and greeting received; walking to meditation cushion.');
  await expect
    .poll(() => snapshots[1]?.players.find((p) => p.name === 'DCK QA')?.action, { timeout: 45000 })
    .toBe('sit');
  expect(snapshots[1].players.find((p) => p.id === initial.id).seatId).toBeTruthy();
  await pages[0].screenshot({ path: artifact('two-clients.png') });
  for (const [kind, x, z] of [
    ['bell', -16, 10.5],
    ['lantern', 8.4, 13],
  ]) {
    await travel(pages[0], kind);
    await expect
      .poll(
        () => {
          const player = snapshots[1]?.players.find((p) => p.id === initial.id);
          return player ? Math.hypot(player.x - x, player.z - z) : Infinity;
        },
        { timeout: 30000 },
      )
      .toBeLessThan(0.4);
    await pages[0].keyboard.press('KeyE');
    await expect.poll(() => worldEvents[1].at(-1)?.kind, { timeout: 12000 }).toBe(kind);
    await expect.poll(() => worldEvents[0].at(-1)?.id).toBe(worldEvents[1].at(-1)?.id);
    expect(worldEvents[1].at(-1).playerId).toBe(initial.id);
    await pages[0].screenshot({ path: artifact('shared-' + kind + '.png') });
  }
  const oldId = snapshots[1].selfId;
  await pages[1].reload();
  await pages[1].getByRole('button', { name: 'Bước vào sân chùa' }).click();
  await expect.poll(() => snapshots[1]?.selfId).not.toBe(oldId);
  await expect(pages[0].locator('.room-count')).toHaveText('2 / ' + capacity);
  expect(new Set(snapshots[0].players.map((p) => p.id)).size).toBe(2);
  expect(websockets.length).toBeGreaterThanOrEqual(2);
  const socketOrigin = (endpoint.protocol === 'https:' ? 'wss://' : 'ws://') + endpoint.host;
  expect(websockets.every((u) => u === socketOrigin)).toBe(true);
  for (const stats of frames) {
    expect(stats.full).toBeGreaterThan(0);
    expect(stats.delta).toBeGreaterThan(0);
    expect(stats.motion).toBeGreaterThan(0);
  }
  expect(errors).toEqual([]);
  const departureAt = Date.now();
  await contexts[1].close();
  await expect(pages[0].locator('.room-count')).toHaveText('1 / ' + capacity, { timeout: 30000 });
  const departureMs = Date.now() - departureAt;
  for (const [id, x, z] of [
    ['pagoda', 45, -31],
    ['bamboo', -46, -34],
    ['moonlight', 29, 45],
    ['tea', -52, 6],
  ]) {
    await travel(pages[0], id);
    await expect
      .poll(
        () => {
          const player = snapshots[0]?.players.find((p) => p.id === initial.id);
          return player ? Math.hypot(player.x - x, player.z - z) : Infinity;
        },
        { timeout: 45000 },
      )
      .toBeLessThan(0.5);
    await pages[0].waitForTimeout(1200);
    await pages[0].screenshot({ path: artifact(id + '.png') });
  }
  expect(errors).toEqual([]);
  const report = {
    verifiedAt: new Date().toISOString(),
    origin,
    scope: loopback ? 'loopback' : 'HTTPS preview',
    testedRoom: url,
    frames,
    healthStatus: healthResponse.status,
    health,
    twoIndependentBrowserContexts: true,
    webSockets: websockets,
    checks: [
      'Frontend + health API on ' + endpoint.protocol,
      'Direct room URL',
      'Two different avatars',
      'Movement received by second client',
      'Greeting received',
      'Meditation seat received',
      'Public room has no chat control',
      'Full and delta snapshots with compact movement updates',
      'Bell and floating lantern events shared between two real clients',
      'Refresh no duplicates',
      'Disconnect removes player',
      'Expanded world map fast travel to pagoda, bamboo grove, moonlight courtyard and tea pavilion',
    ],
    errors,
    departureMs,
    durationSeconds: (Date.now() - start) / 1000,
  };
  await writeFile(artifact('verification.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  await pages[0].screenshot({ path: artifact('failure.png') }).catch(() => {});
  const diagnostic = {
    error: String(error),
    errors,
    networkEvents,
    pathSamples,
    text: await pages[0]
      .locator('body')
      .innerText()
      .catch(() => ''),
  };
  await writeFile(artifact('failure.json'), JSON.stringify(diagnostic, null, 2));
  console.log(JSON.stringify(diagnostic));
  throw error;
} finally {
  await browser.close();
}
