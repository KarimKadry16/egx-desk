// "Was it worth it?" with the click that confirms prepared figures. All figures are invented.
import { expect, test } from '@playwright/test';

test('prepared figures wait for one click, then shares, index and deposit stand side by side', async ({ page }) => {
  await page.goto('http://localhost:4201/#portfolio');
  const part = page.locator('#worth');
  const wait = page.locator('#worth-proposed');
  await expect(wait).toContainText('EGX30 on 15 Jan 2025: 1,000.00 (Invented paper)');
  await expect(wait).toContainText('Deposit rate from 2 Jan 2025: 20% (Invented bank)');
  await expect(part.locator('[data-worth-result]')).toHaveCount(0);
  await wait.getByRole('button').click();
  await expect(wait).toHaveCount(0);
  await expect(part.locator('[data-worth-result]')).toContainText(
    'Your shares gained less than a bank deposit and the EGX30.',
  );
  await expect(part.locator('[data-side=index]')).toContainText('+50.0%');
  await expect(part.locator('[data-worth-count]')).toContainText('All 2 purchases are compared');
  await page.reload();
  await expect(part.locator('[data-side=deposit]')).toContainText('+');
  await expect(wait).toHaveCount(0);

  // The price already contains the fees. Only an entry changes the result, and it can be taken back.
  const gain = part.locator('[data-side=price]');
  const before = await gain.innerText();
  await page.locator('[data-company=XAAA] summary').first().click();
  await expect(page.locator('[data-buy=XAAA-0] [data-result]')).toContainText('fees included in the price');
  const fee = page.locator('#buy-XAAA-0-fee');
  await fee.fill('4000');
  await fee.press('Tab');
  await expect(page.locator('[data-buy=XAAA-0] [data-result]')).toContainText('with the fees you entered');
  expect(await gain.innerText()).not.toBe(before);
  await fee.fill('');
  await fee.press('Tab');
  await expect(gain).toHaveText(new RegExp(before.split('\t')[1]!.replace(/[+.]/g, '\\$&')));
  for (const width of [360, 768, 1300]) {
    await page.setViewportSize({ width, height: 800 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      `${width} px`,
    ).toBeLessThanOrEqual(0);
  }
});
