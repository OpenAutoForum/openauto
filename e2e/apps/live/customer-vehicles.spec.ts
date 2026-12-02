import { expect, type FrameLocator } from '@playwright/test';
import { test } from 'sunpeak/test/live';

test('shows both of Avery’s registered vehicles and their service actions', async ({ live }) => {
	const app = (await live.invoke(
		'What vehicles are registered to my signed-in Kestrel Motors account? Use get_customer_vehicles to show them in the vehicle widget.',
	)) as FrameLocator;

	for (const { title, vin } of [
		{ title: '2022 Kestrel Strata Sport', vin: 'KM1S0000000000001' },
		{ title: '2019 Kestrel Ridgeback Work', vin: 'KM1R0000000000002' },
	]) {
		const card = app.getByRole('listitem').filter({ hasText: title });
		await expect(card.getByRole('heading', { name: title, exact: true })).toBeVisible();
		await expect(card.getByText(new RegExp(vin))).toBeVisible();
		await expect(card.getByRole('button', { name: /check services|consultar servi[cç]os/i })).toBeEnabled();
	}
});
