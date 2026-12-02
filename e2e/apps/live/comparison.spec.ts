import { expect, type FrameLocator } from '@playwright/test';
import { test } from 'sunpeak/test/live';

test('compares the 2025 Strata Core and Sport side by side', async ({ live }) => {
	const app = (await live.invoke(
		'Compare the 2025 Kestrel Strata Core and Sport from the Kestrel Motors catalog. Look up the trims and use compare_products to show them side by side in the comparison widget.',
	)) as FrameLocator;

	await expect(app.getByRole('heading', { name: /^2 (Vehicles|Veículos|Vehículos)$/i })).toBeVisible();
	await expect(app.getByText('Core', { exact: true })).toBeVisible();
	await expect(app.getByText('Sport', { exact: true })).toBeVisible();
	await expect(app.getByRole('img', { name: '2025 Kestrel Strata', exact: true })).toHaveCount(2);
});
