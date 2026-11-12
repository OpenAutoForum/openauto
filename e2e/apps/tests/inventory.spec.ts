import { expect, test } from 'sunpeak/test';
import { expectImagesLoaded, expectTheme, structured } from './helpers.js';

test.describe('search_inventory widget', () => {
	test('renders vehicle cards with pack images', async ({ inspector }) => {
		const result = await inspector.renderTool('search_inventory', {});
		const app = result.app();
		await expect(app.getByRole('heading', { name: /14 vehicles found/ })).toBeVisible();
		const cards = app.locator('article.inventory-vehicle');
		await expect(cards.first()).toBeVisible();
		expect(await cards.count()).toBeGreaterThanOrEqual(1);
		await expectImagesLoaded(app, { min: 1, srcContains: '/pack-assets/' });
	});

	test('renders in the dark theme', async ({ inspector }) => {
		const result = await inspector.renderTool('search_inventory', {}, { theme: 'dark' });
		const app = result.app();
		await expectTheme(app, 'dark');
		await expect(app.locator('article.inventory-vehicle').first()).toBeVisible();
		await expectImagesLoaded(app, { min: 1, srcContains: '/pack-assets/' });
	});

	test('renders localized for pt-BR', async ({ inspector }) => {
		const result = await inspector.renderTool('search_inventory', { conversationLocale: 'pt-BR' });
		const app = result.app();
		await expect(app.getByRole('heading', { name: /veículos encontrados/i })).toBeVisible();
	});

	test('opens the listing detail widget through get_inventory_listing', async ({ inspector, mcp }) => {
		const listing = structured<{ vehicleKey: string }>(
			await mcp.callTool('get_inventory_listing', { vehicleKey: 'km-inv-001' }),
		);
		expect(listing.vehicleKey).toBe('km-inv-001');

		const result = await inspector.renderTool('search_inventory', {}, { displayMode: 'fullscreen' });
		const app = result.app();
		await app.locator('button[data-vehicle-key="km-inv-001"]').click();
		await expect(app.getByRole('heading', { name: '2025 Kestrel Strata Core' }).first()).toBeVisible();
		await expect(app.getByText('View vehicle listing')).toBeVisible();
		await expectImagesLoaded(app, { min: 1, srcContains: '/pack-assets/' });
	});

	test('the search tool returns real listings from the pack', async ({ mcp }) => {
		const search = structured<{ totalResults: number; results: { primaryImageHref: string }[] }>(
			await mcp.callTool('search_inventory', {}),
		);
		expect(search.totalResults).toBeGreaterThan(0);
		expect(search.results[0]?.primaryImageHref).toContain('/pack-assets/');
	});
});
