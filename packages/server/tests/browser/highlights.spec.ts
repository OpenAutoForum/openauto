import { expect, test } from '@playwright/test';

for (const width of [320, 390, 1440]) {
	for (const theme of ['light', 'dark']) {
		test(`listing highlights fit ${width}px in ${theme} mode`, async ({ page }) => {
			await page.setViewportSize({ width, height: 1000 });
			await page.goto('/?highlights&cards');
			await page.evaluate((theme) => {
				document.documentElement.dataset.theme = theme;
				document.documentElement.style.colorScheme = theme;
			}, theme);
			await expect(page.getByText('Good Deal', { exact: true })).toHaveCount(2);
			await expect(page.getByText('At Dealer', { exact: true })).toHaveCount(0);
			await expect(page.locator('del')).toHaveCount(2);
			await expect(page.getByText('Vehicle highlights and previous prices are simulated for this demo.')).toBeVisible();
			await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
			await page.goto('/?highlights&cards&long&empty');
			const label = page.getByText('A featured vehicle with a longer approved label for responsive display testing', {
				exact: true,
			});
			await expect(label).toHaveCount(2);
			for (const element of await label.all()) {
				const box = await element.boundingBox();
				expect(box).not.toBeNull();
				expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
			}
			await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
		});
	}
}

test('detail uses the same highlight, suppresses routine availability and preserves transit', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 1000 });
	await page.goto('/?highlights');
	await expect(page.getByText('Good Deal', { exact: true })).toBeVisible();
	await expect(page.getByText('At Dealer', { exact: true })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Simulate contact' })).toBeVisible();
	await page.goto('/?highlights&transit');
	await expect(page.getByText('In Transit', { exact: true })).toBeVisible();
	await expect(page.getByText('Good Deal', { exact: true })).toHaveCount(0);
	await page.goto('/?highlights&none');
	await expect(page.getByText('At Dealer', { exact: true })).toHaveCount(0);
	await expect(page.getByText('Good Deal', { exact: true })).toHaveCount(0);
});
