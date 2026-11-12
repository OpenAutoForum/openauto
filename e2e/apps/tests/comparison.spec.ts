import { expect, test } from 'sunpeak/test';
import { expectImagesLoaded, expectTheme, structured } from './helpers.js';

test.describe('product comparison', () => {
	test('search_products → get_product_trims → compare_products renders N cards with pack images', async ({
		inspector,
		mcp,
	}) => {
		const models = structured<{ models: { modelName: string; modelYears: number[] }[] }>(
			await mcp.callTool('search_products', { make: 'Kestrel' }),
		).models;
		const strata = models.find((model) => model.modelName === 'Strata');
		expect(strata, 'Strata is in the example catalog').toBeDefined();

		const trims = structured<{ trims: { vehicleId: string; trimName: string }[] }>(
			await mcp.callTool('get_product_trims', {
				make: 'Kestrel',
				model: 'Strata',
				modelYear: strata?.modelYears[0],
			}),
		).trims;
		expect(trims.length).toBeGreaterThanOrEqual(2);
		const vehicleIds = trims.map((trim) => trim.vehicleId);

		const summary = await mcp.callTool('compare_products', { vehicleIds });
		expect(summary.isError).toBeFalsy();
		expect(summary.content?.[0]?.text).toBe(
			`Comparison ready for ${vehicleIds.length} vehicles. See the visual above.`,
		);

		const result = await inspector.renderTool('compare_products', { vehicleIds });
		const app = result.app();
		await expect(app.getByText(`${vehicleIds.length} Vehicles`)).toBeVisible();
		for (const trim of trims) {
			await expect(app.getByText(trim.trimName, { exact: true }).first()).toBeVisible();
		}
		await expectImagesLoaded(app, { min: vehicleIds.length, srcContains: '/pack-assets/' });
	});

	test('renders in the dark theme', async ({ inspector }) => {
		const result = await inspector.renderTool(
			'compare_products',
			{ vehicleIds: ['700000000000001', '700000000000002'] },
			{ theme: 'dark' },
		);
		const app = result.app();
		await expectTheme(app, 'dark');
		await expect(app.getByText('2 Vehicles')).toBeVisible();
		await expectImagesLoaded(app, { min: 2, srcContains: '/pack-assets/' });
	});
});
