import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { activatePack, resetActivePack } from '../../src/pack/active-pack.js';
import { testPack } from '../../src/test-support/test-pack.js';
import { buildWidgetConfig } from '../../src/widgets/config.js';
import { buildWidgetHtml } from '../../src/widgets/resources.js';
import { market } from './test-brand.js';

test('production booking bundle starts without Node globals in the iframe', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	const assetOrigin = 'https://production-widget.example';
	activatePack(testPack, { baseUrl: 'http://localhost:3200' });
	const html = buildWidgetHtml(
		'booking-wizard',
		assetOrigin,
		buildWidgetConfig({ ...testPack.config, defaultLocale: 'pt-BR', market }),
	);
	resetActivePack();
	await page.route('**/scheduler-widget.html*', (route) => route.fulfill({ contentType: 'text/html', body: html }));
	await page.route(`${assetOrigin}/assets/*`, async (route) => {
		const name = new URL(route.request().url()).pathname.split('/').pop();
		if (!name) throw new Error('Missing production asset name');
		await route.fulfill({
			contentType: name.endsWith('.css') ? 'text/css' : 'application/javascript',
			headers: { 'Access-Control-Allow-Origin': '*' },
			body: await readFile(resolve(import.meta.dirname, '../../dist/widget-ui', name)),
		});
	});
	await page.goto('/scheduler.html?widget=booking-wizard&theme=light');
	await expect
		.poll(async () => ({
			connected: await page.locator('body').getAttribute('data-connected'),
			errors: [...errors],
		}))
		.toEqual({ connected: 'true', errors: [] });
	const widget = page.frameLocator('#widget');
	await expect(widget.getByRole('heading', { name: 'Selecione seu veículo', exact: true })).toBeVisible();
	await expect(widget.getByText('12.000 km', { exact: true })).toBeVisible();
	expect(errors).toEqual([]);
});
