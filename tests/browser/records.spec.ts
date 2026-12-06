import { expect, test, type Page } from '@playwright/test';

test('two visitors share lanterns and reflections, with private editing rights after reload', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const a = await browser.newContext(),
    b = await browser.newContext();
  const author = await a.newPage(),
    reader = await b.newPage();
  const url = '/?room=book-' + Date.now() + '&instance=3&region=eu';
  const errors: string[] = [];
  const enter = async (page: Page) => {
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem('an-nhien-quality', 'low'));
    await page.goto(url);
    await page.getByRole('button', { name: 'Bước vào sân chùa', exact: true }).click();
    await expect(page.locator('.onboarding')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Trò chuyện', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Sổ lưu bút', exact: true }).click();
    await expect(page.locator('.placement button')).toHaveCount(24);
  };
  try {
    await enter(author);
    await enter(reader);
    for (const wish of [true, false]) {
      const text = wish ? 'Bình an trên đường về' : 'Hôm nay tôi đã lắng nghe';
      if (!wish) {
        for (const page of [author, reader])
          await page.getByRole('button', { name: 'Suy ngẫm', exact: true }).click();
      }
      await author.getByRole('button', { name: '1 · Còn trống', exact: true }).click();
      await author.locator('.message-form textarea').fill(text);
      await author.getByRole('button', { name: 'Ngọc bích', exact: true }).click();
      if (!wish) await author.getByLabel('Vật mang lời nhắn').selectOption('lantern');
      await author.getByRole('button', { name: 'Đến địa điểm để đặt' }).click();
      await author.getByRole('button', { name: wish ? 'Treo đèn' : 'Đặt lời nhắn', exact: true }).click();
      await expect(reader.locator('.garden-row')).toContainText(text);
      await reader.getByRole('button', { name: '1 · Đã đặt', exact: true }).click();
      await expect(reader.getByRole('button', { name: 'Sửa', exact: true })).toHaveCount(0);
      await reader.getByRole('button', { name: 'Báo cáo', exact: true }).click();
      await expect(reader.locator('.form-notice')).toHaveText('Đã gửi báo cáo.');
      await author.getByRole('checkbox', { name: 'Bản ghi của tôi' }).check();
      await expect(author.locator('.garden-row')).toContainText(text);
      await author.getByRole('button', { name: 'Sửa', exact: true }).click();
      await author.locator('.message-form textarea').fill(text + ' 🌿');
      await author.getByRole('button', { name: 'Lưu thay đổi' }).click();
      await expect(reader.locator('.record-detail blockquote')).toHaveText(text + ' 🌿');
      await reader.getByLabel('Tìm lời nhắn').fill('zzzz');
      await expect(reader.locator('.garden-row')).toHaveCount(0);
      await reader.getByLabel('Tìm lời nhắn').fill('');
      await enter(author);
      if (!wish) await author.getByRole('button', { name: 'Suy ngẫm', exact: true }).click();
      await author.getByRole('button', { name: '1 · Đã đặt', exact: true }).click();
      await author.getByRole('button', { name: 'Xóa', exact: true }).click();
      await author.getByRole('button', { name: 'Xác nhận xóa' }).click();
      await expect(reader.getByRole('button', { name: '1 · Còn trống', exact: true })).toBeVisible();
    }
    expect(errors).toEqual([]);
  } finally {
    await Promise.all([a.close(), b.close()]);
  }
});

test('entry and settings support English and Korean on a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Ngôn ngữ' }).selectOption('en');
  await page.getByLabel('Display name').fill('Lotus');
  await page.getByRole('button', { name: 'Enter the temple' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Language', { exact: true }).selectOption('ko');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  await page.getByLabel('하늘과 빛').selectOption('night');
  await expect(page.getByLabel('하늘과 빛')).toHaveValue('night');
  await page.reload();
  await expect(page.getByRole('button', { name: '산사 들어가기' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
