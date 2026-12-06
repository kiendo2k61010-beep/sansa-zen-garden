import { test, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { OUTER_LANDMARKS } from '../../shared/village';

for (const mobile of [false, true])
  test.describe(mobile ? 'touch viewport' : 'desktop viewport', () => {
    test.use(
      mobile
        ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
        : { viewport: { width: 1440, height: 900 } },
    );
    test('the village map takes a visitor to the ridge, bridge and reflection court', async ({
      page,
    }, testInfo) => {
      test.setTimeout(150000);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (e) => {
        if (e.type() === 'error' && e.text().includes('THREE.WebGLProgram')) errors.push(e.text());
      });
      await page.addInitScript(
        (quality) => {
          localStorage.setItem('an-nhien-quality', quality);
        },
        mobile ? 'low' : 'medium',
      );
      await page.goto(
        (process.env.SANSA_WALKTHROUGH_URL || '') +
          '/?room=village-walkthrough-' +
          process.pid +
          '&region=apac&instance=' +
          (mobile ? 1 : 0),
      );
      await page.getByRole('button', { name: 'Bước vào sân chùa' }).click();
      await expect(page.locator('.onboarding')).toHaveCount(0);
      const toggle = page.getByRole('button', { name: 'Mở minimap' });
      if (mobile) await toggle.tap();
      else await toggle.click();
      if (mobile)
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth && navigator.maxTouchPoints > 0,
          ),
        ).toBe(true);
      await page.getByLabel('Dịch chuyển nhanh').check();
      const zones = [];
      for (const id of ['pagoda', 'lake', 'reflection'] as const) {
        const p = OUTER_LANDMARKS.find((landmark) => landmark.id === id)!;
        await page.getByLabel('Địa điểm', { exact: true }).selectOption(id);
        await page.locator('.map-route').getByRole('button', { name: 'Đi đến', exact: true }).click();
        await page.waitForFunction(({ x, z }) => {
          const self = document.querySelector('.minimap [data-player-marker="self"]');
          return (
            !!self &&
            Math.hypot(Number(self.getAttribute('cx')) - x, Number(self.getAttribute('cy')) - z) < 0.6
          );
        }, p);
        await toggle.click();
        const sample = await page.evaluate(async () => {
          await new Promise((resolve) => setTimeout(resolve, 700));
          const canvas = document.querySelector('canvas')!;
          const gl = canvas.getContext('webgl2')!;
          const methods = [
            'drawArrays',
            'drawElements',
            'drawArraysInstanced',
            'drawElementsInstanced',
          ] as const;
          let submissions = 0,
            frames = 0;
          const callsPerFrame: number[] = [];
          for (const name of methods) {
            const draw = gl[name];
            Object.defineProperty(gl, name, {
              configurable: true,
              value: (...args: unknown[]) => {
                submissions++;
                return Reflect.apply(draw, gl, args);
              },
            });
          }
          const start = performance.now(),
            times: number[] = [];
          await new Promise<void>((resolve) => {
            let before = start;
            function frame(t: number) {
              if (t > before) times.push(t - before);
              if (submissions > 0) {
                frames++;
                callsPerFrame.push(submissions);
              }
              submissions = 0;
              before = t;
              if (t - start > 4200) resolve();
              else requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
          });
          const sum = times.reduce((a, b) => a + b, 0);
          times.sort((a, b) => a - b);
          callsPerFrame.sort((a, b) => a - b);
          for (const name of methods) Reflect.deleteProperty(gl, name);
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          return {
            frames,
            fps: Math.round((frames * 10000) / sum) / 10,
            p95FrameMs: times[Math.floor(times.length * 0.95)],
            draws: callsPerFrame[Math.floor(callsPerFrame.length / 2)],
            viewport: [innerWidth, innerHeight],
            resolution: [canvas.width, canvas.height],
            gpu: ext && gl?.getParameter(ext.UNMASKED_RENDERER_WEBGL),
            quality: localStorage.getItem('an-nhien-quality'),
          };
        });
        expect(sample.frames).toBeGreaterThan(0);
        zones.push({ id, ...sample });
        await page.screenshot({
          path: 'artifacts/village-' + (mobile ? 'touch-' : '') + id + '.jpg',
          type: 'jpeg',
          quality: 83,
        });
        await toggle.click();
      }
      await writeFile(
        'artifacts/village-' + (mobile ? 'touch-' : '') + 'walkthrough.json',
        JSON.stringify({ browser: testInfo.project.use.channel, zones, errors }, null, 2),
      );
      expect(errors).toEqual([]);
    });
  });
