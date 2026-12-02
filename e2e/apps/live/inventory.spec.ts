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
