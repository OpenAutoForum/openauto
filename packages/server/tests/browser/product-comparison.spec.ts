import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

for (const [locale, heading, cta, price, notice] of [
	['pt-BR', '2 Veículos', 'Ver estoque', '126.590,00', 'Demo independente Example Motors.'],
	['en-US', '2 Vehicles', 'View inventory', '126,590.00', 'Independent Example Motors demo.'],
	['es-MX', '2 Vehículos', 'Ver inventario', '126,590.00', 'Demo independiente Example Motors.'],
]) {
	test(`Branded comparison: ${locale} overrides conflicting host and deployment languages`, async ({ page }) => {
		await page.route('**/__built/*', async (route) => {
			const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
			const body = await readFile(resolve('dist/widget-ui', name));
			await route.fulfill({
				body,
				contentType: name.endsWith('.css') ? 'text/css' : 'application/javascript',
			});
		});
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(
			`/scheduler.html?widget=product-comparison&built=1&brand=testmotors&locale=${locale === 'pt-BR' ? 'en-US' : 'pt-BR'}&forcedLocale=pt-BR&conversationLocale=${locale}`,
		);
		const widget = page.frameLocator('#widget');
		await expect(widget.getByRole('heading', { name: heading, exact: true })).toBeVisible();
		await expect(widget.getByText(price, { exact: false })).toContainText(locale === 'es-MX' ? 'BRL' : 'R$');
		await expect(widget.getByRole('note')).toContainText(notice);
		await widget.getByRole('button', { name: cta, exact: true }).first().click();
		await expect
			.poll(() =>
				page.evaluate(() =>
					JSON.stringify((window as unknown as { schedulerHost: { messages: unknown[] } }).schedulerHost.messages),
				),
			)
			.toContain(`${cta}: 2026 Example Motors Kestrix`);
		expect(errors).toEqual([]);
	});
}

for (const [locale, heading, cta, price] of [
	['pt-BR', '2 Veículos', 'Ver estoque', '169.900,00'],
	['en-US', '2 Vehicles', 'View inventory', '169,900.00'],
	['es-MX', '2 Vehículos', 'Ver inventario', '169,900.00'],
]) {
	test(`Regional comparison preserves BRL with ${locale} presentation`, async ({ page }) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(`/scheduler.html?widget=product-comparison&state=regional-comparison&locale=${locale}`);
		await expect
			.poll(async () => ({
				connected: await page.locator('body').getAttribute('data-connected'),
				errors,
			}))
			.toEqual({ connected: 'true', errors: [] });
		const widget = page.frameLocator('#widget');
		await expect(widget.getByRole('heading', { name: heading, exact: true })).toBeVisible();
		await expect(widget.getByText(price, { exact: false })).toContainText(locale === 'es-MX' ? 'BRL' : 'R$');
		await widget.getByRole('button', { name: cta, exact: true }).first().click();
		await expect
			.poll(async () =>
				page.evaluate(() =>
					JSON.stringify((window as unknown as { schedulerHost: { messages: unknown[] } }).schedulerHost.messages),
				),
			)
			.toContain(`${cta}: 2024 Example Motors Lumora One`);
		expect(errors).toEqual([]);
	});
}
