import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

// Exercise the ordinary map and rendered game on a locally started production build.
const origin = new URL(process.env.SOAK_URL || 'http://127.0.0.1:3005');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const seconds = Number(process.env.SOAK_SECONDS || 360);
assert.ok(Number.isFinite(seconds) && seconds >= 30);
const destinations = ['temple', 'moonlight', 'bamboo', 'pagoda', 'lake', 'reflection'];
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ],
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('an-nhien-quality', 'medium'));
  await page.goto(new URL('/?room=local-browser-soak&instance=0&region=qa', origin).href);
  await page.getByRole('button', { name: 'Bước vào sân chùa', exact: true }).click();
  await page.locator('.onboarding').waitFor({ state: 'detached' });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const sampleHeap = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    return metrics.find((m) => m.name === 'JSHeapUsedSize').value;
  };
  const renderer = await page
    .locator('canvas')
    .first()
    .evaluate((canvas) => {
      const gl = canvas.getContext('webgl2');
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    });
  const start = Date.now(),
    heapStart = await sampleHeap(),
    samples = [];
  for (const id of destinations) {
    await page.getByRole('button', { name: 'Mở minimap' }).click();
    await page.getByLabel('Dịch chuyển nhanh').check();
    await page.getByLabel('Địa điểm').selectOption(id);
    await page.getByRole('button', { name: 'Đi đến', exact: true }).click();
    await page.getByRole('button', { name: 'Mở minimap' }).click();
    await page.waitForTimeout(700);
    const frame = await page.evaluate(
      (duration) =>
        new Promise((resolve) => {
          const intervals = [];
          const begin = performance.now();
          let last = begin;
          const step = (now) => {
            if (now > last) intervals.push(now - last);
            last = now;
            if (now - begin < duration) return requestAnimationFrame(step);
            intervals.sort((a, b) => a - b);
            resolve({
              fps: Math.round(((1000 * intervals.length) / (now - begin)) * 10) / 10,
              p95ms: intervals[Math.floor(intervals.length * 0.95)],
            });
          };
          requestAnimationFrame(step);
        }),
      (seconds * 1000) / destinations.length,
    );
    samples.push({
      landmark: id,
      elapsedSeconds: (Date.now() - start) / 1000,
      heapBytes: await sampleHeap(),
      ...frame,
    });
  }
  await mkdir('artifacts', { recursive: true });
  const report = {
    chrome: browser.version(),
    renderer,
    viewport: '1280x800',
    preset: 'medium',
    visitors: 1,
    heapStart,
    samples,
    errors,
  };
  await writeFile('artifacts/v2-browser-soak.json', JSON.stringify(report, null, 2) + '\n');
  console.log(report);
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
