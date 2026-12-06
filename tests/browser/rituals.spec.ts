import { expect, test, type Page } from '@playwright/test';

async function enter(page: Page) {
  await page.addInitScript(() => localStorage.setItem('an-nhien-quality', 'low'));
  await page.goto('/?room=ritual-acceptance&region=apac');
  await page.getByRole('button', { name: 'Bước vào sân chùa', exact: true }).click();
  await expect(page.locator('.onboarding')).toHaveCount(0);
}
async function game(page: Page) {
  return page.evaluate(async () => {
    const path = '/src/state.ts';
    return (await import(/* @vite-ignore */ path)).getState();
  });
}
async function travel(page: Page, id: string) {
  await page.getByRole('button', { name: 'Mở minimap' }).click();
  await page.getByLabel('Dịch chuyển nhanh').check();
  await page.getByLabel('Địa điểm').selectOption(id);
  await page.getByRole('button', { name: 'Đi đến', exact: true }).click();
  await page.getByRole('button', { name: 'Mở minimap' }).click();
}
test('single bow, standing timer, audible chanting controls, mixer and private practice journal', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('sansa-beads') === null) localStorage.setItem('sansa-beads', '107');
    const notes: { at: number; offset: number; rms: number }[] = [];
    Object.assign(window, { chantStarts: notes });
    const original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0, duration?: number) {
      if (this.buffer?.duration === 8) {
        const waveform = this.buffer.getChannelData(0);
        notes.push({
          at: Date.now(),
          offset,
          rms: Math.sqrt(waveform.reduce((sum, x) => sum + x * x, 0) / waveform.length),
        });
      }
      return duration === undefined
        ? original.call(this, when, offset)
        : original.call(this, when, offset, duration);
    };
  });
  await enter(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.getByRole('button', { name: 'Chuỗi hạt', exact: true }).click();
  await page.getByRole('button', { name: 'Lần một hạt', exact: true }).click();
  await expect(page.locator('.bead-number strong')).toHaveText('108');
  await page.getByRole('button', { name: 'Lần một hạt', exact: true }).click();
  await expect(page.locator('.bead-number strong')).toHaveText('01');
  await page.getByRole('button', { name: 'Đóng bảng' }).click();
  await page.getByRole('button', { name: 'Sổ thực hành', exact: true }).click();
  await page.getByLabel('Số lễ trong thời thực tập').selectOption('3');
  await page.getByRole('button', { name: 'Một lễ', exact: true }).click();
  await expect.poll(async () => (await game(page)).bows).toBe(1);
  await expect.poll(async () => (await game(page)).action).toBe('idle');
  await page.getByRole('button', { name: 'Thiền đứng', exact: true }).click();
  await expect.poll(async () => (await game(page)).meditationSeconds).toBeGreaterThanOrEqual(1);
  await page.getByRole('button', { name: /^Kết thúc ·/ }).click();
  await page.getByRole('button', { name: 'Gõ đều', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dừng nhịp' })).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(async () => (await game(page)).players.some((p: { action: string }) => p.action === 'moktak'))
    .toBe(true);
  await page.getByRole('button', { name: 'Dừng nhịp' }).click();
  await page.getByRole('button', { name: 'Nhật ký', exact: true }).click();
  for (const name of ['Lượt lễ', 'Buổi thiền', 'Vòng 108 hạt'])
    await expect(
      page
        .getByRole('row', { name: new RegExp(name) })
        .locator('td')
        .last(),
    ).toHaveText('1');
  await page.getByRole('button', { name: 'Thời khóa', exact: true }).click();
  await page.getByRole('button', { name: 'Niệm riêng', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Niệm riêng' })).toHaveAttribute('aria-pressed', 'true');
  const privateNote = await page.evaluate(() =>
    (window as unknown as { chantStarts: { offset: number; rms: number }[] }).chantStarts.at(-1),
  );
  expect(privateNote?.offset).toBe(0);
  expect(privateNote?.rms).toBeGreaterThan(0.01);
  await expect(page.getByText('05:00 · 18:00 KST')).toBeVisible();
  const ceremonyStart = Math.floor(Date.now() / 60000) * 60000;
  const currentMinute = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(ceremonyStart);
  await page.getByLabel('Thêm giờ tụng tại máy này (ICT)').fill(currentMinute);
  await page.getByRole('button', { name: 'Lưu thời khóa' }).click();
  await page.getByRole('button', { name: 'Theo thời khóa' }).click();
  await expect(page.getByRole('button', { name: 'Theo thời khóa' })).toHaveAttribute('aria-pressed', 'true');
  const scheduled = await page.evaluate(
    () => (window as unknown as { chantStarts: { at: number; offset: number }[] }).chantStarts,
  );
  expect(scheduled.length).toBeGreaterThanOrEqual(2);
  const note = scheduled.at(-1)!;
  const expectedOffset = ((note.at - ceremonyStart) / 1000) % 8;
  expect(
    Math.min(Math.abs(note.offset - expectedOffset), 8 - Math.abs(note.offset - expectedOffset)),
  ).toBeLessThan(1);
  await page.getByRole('button', { name: 'Đóng bảng' }).click();
  await page.getByRole('button', { name: 'Âm thanh', exact: true }).click();
  await page.getByRole('slider', { name: 'Tụng niệm', exact: true }).fill('0.32');
  await page.getByRole('button', { name: 'Tụng niệm · Tắt tiếng' }).click();
  await expect(page.getByRole('button', { name: 'Tụng niệm · Tắt tiếng' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.reload();
  await page.getByRole('button', { name: 'Bước vào sân chùa', exact: true }).click();
  await page.getByRole('button', { name: 'Âm thanh', exact: true }).click();
  await expect(page.getByRole('slider', { name: 'Tụng niệm', exact: true })).toHaveValue('0.32');
  await expect(page.getByRole('button', { name: 'Tụng niệm · Tắt tiếng' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(errors).toEqual([]);
});
test('incense offering, moonlight dance variations and a complete guided pagoda circuit', async ({
  page,
}) => {
  test.setTimeout(120000);
  await enter(page);
  await travel(page, 'temple');
  await page.getByRole('button', { name: 'Đi đến Tượng Phật', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect
    .poll(
      async () => {
        const s = await game(page);
        return Math.hypot(s.x, s.z + 6.2);
      },
      { timeout: 30000 },
    )
    .toBeLessThan(0.4);
  await page.keyboard.press('KeyI');
  await expect.poll(async () => (await game(page)).action).toBe('incense');
  await expect.poll(async () => (await game(page)).action).toBe('idle');
  await travel(page, 'moonlight');
  await page.getByRole('button', { name: 'Múa', exact: true }).click();
  await expect.poll(async () => (await game(page)).action).toBe('dance-sway');
  await page.keyboard.press('Digit1');
  await expect.poll(async () => (await game(page)).action).toBe('idle');
  await page.keyboard.press('KeyE');
  await page.getByRole('button', { name: 'Đung đưa', exact: true }).click();
  await expect.poll(async () => (await game(page)).action).toBe('dance-sway');
  await page.getByRole('button', { name: 'Bước theo nhạc', exact: true }).click();
  await expect.poll(async () => (await game(page)).action).toBe('dance-step');
  await page.getByRole('button', { name: 'Bước theo nhạc', exact: true }).click();
  await page.getByRole('button', { name: 'Đóng bảng' }).click();
  await travel(page, 'pagoda');
  await expect.poll(async () => (await game(page)).interaction).toBe('Kinh hành');
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await game(page)).interaction).toBe('Dừng kinh hành');
  await expect
    .poll(
      async () =>
        page.evaluate(async () => {
          const mod = '/src/practice.ts';
          return (await import(/* @vite-ignore */ mod)).readJournal().total.laps;
        }),
      { timeout: 55000 },
    )
    .toBeGreaterThanOrEqual(1);
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await game(page)).interaction).toBe('Kinh hành');
});
