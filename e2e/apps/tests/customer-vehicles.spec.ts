import { expect, test } from 'sunpeak/test';
import { expectTheme, structured } from './helpers.js';

test.describe('get_customer_vehicles widget', () => {
	test('lists the signed-in demo customer vehicles', async ({ inspector, mcp }) => {
		const { vehicles } = structured<{ vehicles: { vin: string }[] }>(await mcp.callTool('get_customer_vehicles', {}));
		expect(vehicles.length).toBe(2);

		const result = await inspector.renderTool('get_customer_vehicles', {});
		const app = result.app();
		await expect(app.getByText('2 Vehicles')).toBeVisible();
		for (const { vin } of vehicles) {
			await expect(app.getByText(`VIN: ${vin}`)).toBeVisible();
		}
	});

	test('renders in the dark theme', async ({ inspector }) => {
		const result = await inspector.renderTool('get_customer_vehicles', {}, { theme: 'dark' });
		await expectTheme(result.app(), 'dark');
		await expect(result.app().getByText('2 Vehicles')).toBeVisible();
	});
});
