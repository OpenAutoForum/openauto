import { expect, type FrameLocator } from '@playwright/test';
import { test } from 'sunpeak/test/live';

test('shows the Kestrel Strata Core and its pack image in ChatGPT', async ({ live }) => {
	// Sunpeak exposes a subset of the Playwright FrameLocator type.
	const app = (await live.invoke(
		'Use the search_inventory tool to show me new 2025 Kestrel Strata vehicles in the interactive inventory widget. Search all dealers.',
	)) as FrameLocator;

	const card = app.locator('article.inventory-vehicle:has(button[data-vehicle-key="km-inv-001"])');
	await expect(card.getByRole('heading', { name: 'Kestrel Strata', exact: true })).toBeVisible();
	await expect(card.getByText('Core', { exact: true })).toBeVisible();

	const image = card.getByRole('img', { name: '2025 Kestrel Strata', exact: true });
	await image.scrollIntoViewIfNeeded();
	await expect(image).toHaveAttribute('src', /^https:\/\/.+\/pack-assets\/strata\.svg$/);
	await expect.poll(() => image.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
});

test('shows only the new Strata within a $33,000 inventory budget', async ({ live }) => {
	const app = (await live.invoke(
		'Show me new 2025 Kestrel Strata listings under US $33,000 across all dealers. Use search_inventory and show the interactive results.',
	)) as FrameLocator;

	const cards = app.locator('article.inventory-vehicle');
	await expect(cards).toHaveCount(1);
	await expect(cards.getByRole('heading', { name: 'Kestrel Strata', exact: true })).toBeVisible();
	await expect(cards.getByText('Core', { exact: true })).toBeVisible();
	await expect(cards.getByText(/31[,.]900/)).toBeVisible();
});
