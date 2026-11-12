import { expect, test } from 'sunpeak/test';
import { expectImagesLoaded, scrollToTop } from './helpers.js';

// Light-theme baselines, one per widget. Run only through `pnpm test:apps:visual` (grep @visual), inside the
// Playwright container that generated them: fonts and anti-aliasing differ per platform.
test.describe('widget visuals @visual', () => {
	test('search_inventory gallery', async ({ inspector }) => {
		const result = await inspector.renderTool('search_inventory', {}, { theme: 'light' });
		const app = result.app();
		await expect(app.getByRole('heading', { name: /14 vehicles found/ })).toBeVisible();
		await expectImagesLoaded(app, { min: 14, srcContains: '/pack-assets/' });
		await scrollToTop(app);
		await result.screenshot('inventory-gallery');
	});

	test('inventory listing detail', async ({ inspector }) => {
		const result = await inspector.renderTool('search_inventory', {}, { theme: 'light', displayMode: 'fullscreen' });
		const app = result.app();
		await app.locator('button[data-vehicle-key="km-inv-001"]').click();
		await expect(app.getByText('View vehicle listing')).toBeVisible();
		await expectImagesLoaded(app, { min: 1, srcContains: '/pack-assets/' });
		await scrollToTop(app);
		await result.screenshot('inventory-detail');
	});

	test('compare_products', async ({ inspector }) => {
		const vehicleIds = ['700000000000001', '700000000000002', '700000000000003'];
		const result = await inspector.renderTool('compare_products', { vehicleIds }, { theme: 'light' });
		const app = result.app();
		await expect(app.getByText('3 Vehicles')).toBeVisible();
		await expectImagesLoaded(app, { min: 3, srcContains: '/pack-assets/' });
		await scrollToTop(app);
		await result.screenshot('product-comparison');
	});

	test('get_customer_vehicles', async ({ inspector }) => {
		const result = await inspector.renderTool('get_customer_vehicles', {}, { theme: 'light' });
		await expect(result.app().getByText('2 Vehicles')).toBeVisible();
		await result.screenshot('customer-vehicles');
	});

	test('start_booking', async ({ inspector }) => {
		const result = await inspector.renderTool('start_booking', {}, { theme: 'light' });
		const app = result.app();
		await expect(app.getByText('Select your vehicle')).toBeVisible();
		await result.screenshot('booking-wizard');
	});

	// No appointment-creating test runs in the @visual selection, so both wizards show their empty state.
	test('start_update', async ({ inspector }) => {
		const result = await inspector.renderTool('start_update', {}, { theme: 'light' });
		const app = result.app();
		await expect(app.getByText('No upcoming appointments', { exact: true })).toBeVisible();
		await result.screenshot('update-wizard');
	});

	test('start_cancellation', async ({ inspector }) => {
		const result = await inspector.renderTool('start_cancellation', {}, { theme: 'light' });
		const app = result.app();
		await expect(app.getByText('No upcoming appointments', { exact: true })).toBeVisible();
		await result.screenshot('cancellation-wizard');
	});
});
