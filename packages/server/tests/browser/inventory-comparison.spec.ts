import { expect, test } from '@playwright/test';

test('compares distinct listings, keeps selection across filters and restores focus', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 779 });
	await page.goto('/?inventory');
	await page.getByRole('button', { name: 'List', exact: true }).click();
	const cards = page.locator('.inventory-list > li');
	await cards.nth(0).getByRole('checkbox').check();
	await cards.nth(1).getByRole('checkbox').check();
	await cards.nth(2).getByRole('checkbox').check();
	await expect(cards.nth(3).getByRole('checkbox')).toBeDisabled();
	const compare = page.getByRole('button', {
		name: 'Compare (3/3)',
		exact: true,
	});
	await compare.click();
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByRole('columnheader')).toHaveCount(4);
	await expect(dialog.getByRole('rowheader', { name: 'Transmission', exact: true })).toBeVisible();
	await expect(dialog).toContainText('Not provided');
	await page.keyboard.press('Escape');
	await expect(compare).toBeFocused();
	await page.getByRole('combobox', { name: 'Vehicle category' }).selectOption('SEDAN');
	await expect(page.locator('.inventory-comparison')).toContainText('Outside current results');
	await page.getByRole('button', { name: 'Remove demo-0', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Compare (2/3)', exact: true })).toBeVisible();
	await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('embedded regional discovery exposes model and price without horizontal overflow', async ({ page }) => {
	await page.setViewportSize({ width: 593, height: 779 });
	await page.goto('/?inventory&regional');
	const card = page.locator('.inventory-vehicle').first();
	const identity = await card.getByRole('heading').boundingBox();
	const price = await card.locator('.inventory-price').boundingBox();
	// Reserve the bottom 180px for a host composer; fixture has no live ChatGPT chrome.
	expect((identity?.y ?? 779) + (identity?.height ?? 0)).toBeLessThan(599);
	expect((price?.y ?? 779) + (price?.height ?? 0)).toBeLessThan(599);
	await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(593);
});

test('vertical list expands loaded batches and keeps its extent after details', async ({ page }) => {
	await page.goto('/?inventory');
	await page.getByRole('button', { name: 'List', exact: true }).click();
	await expect(page.locator('.inventory-list > li')).toHaveCount(6);
	await page.getByRole('button', { name: 'Show more loaded options' }).click();
	await expect(page.locator('.inventory-list > li')).toHaveCount(12);
	await expect(page.locator('.inventory-list > li').nth(6).locator('.inventory-view button')).toBeFocused();
	await page.locator('.inventory-list > li').nth(8).locator('.inventory-view button').click();
	await page.getByRole('button', { name: 'Back to results' }).click();
	await expect(page.locator('.inventory-list > li')).toHaveCount(12);
});

test('remote loading reveals and focuses the first new listing in a vertical list', async ({ page }) => {
	await page.goto('/?inventory&paging');
	await page.getByRole('button', { name: 'List', exact: true }).click();
	await expect(page.locator('.inventory-list > li')).toHaveCount(6);
	await page.getByRole('button', { name: 'Load more vehicles', exact: true }).click();
	await expect(page.locator('.inventory-list > li')).toHaveCount(12);
	await expect(page.locator('.inventory-list > li').nth(6).locator('.inventory-view button')).toBeFocused();
	await expect(page.getByText('12 options loaded', { exact: true })).toBeVisible();
});
