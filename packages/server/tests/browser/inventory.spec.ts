import { expect, test } from '@playwright/test';

for (const width of [320, 390, 820, 1440]) {
	for (const theme of ['light', 'dark']) {
		test(`inventory filters and navigation at ${width}px in ${theme}`, async ({ page }) => {
			await page.setViewportSize({ width, height: 1000 });
			await page.goto('/?inventory');
			await page.evaluate((theme) => {
				document.documentElement.style.colorScheme = theme;
			}, theme);
			const browser = page.locator('.inventory-browser');
			await expect(
				browser.getByRole('heading', {
					name: '12 vehicles found',
					exact: true,
				}),
			).toBeVisible();
			const rail = browser.locator('.inventory-rail');
			await browser.getByRole('button', { name: 'Next vehicles', exact: true }).click();
			await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(50);
			await page.waitForTimeout(600);
			const before = await rail.evaluate((el) => el.scrollLeft);
			await rail.locator('li').nth(1).locator('.inventory-view button').click();
			await page.getByRole('button', { name: 'Back to results' }).click();
			await expect.poll(async () => Math.abs((await rail.evaluate((el) => el.scrollLeft)) - before)).toBeLessThan(5);
			const contrast = await browser
				.locator('.inventory-view button')
				.first()
				.evaluate((element) => {
					const style = getComputedStyle(element);
					const luminance = (color: string) => {
						const rgb =
							color
								.match(/[\d.]+/g)
								?.slice(0, 3)
								.map(Number) ?? [];
						const linear = rgb.map((value) => {
							const channel = value / 255;
							return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
						});
						return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
					};
					const a = luminance(style.color),
						b = luminance(style.backgroundColor);
					return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
				});
			expect(contrast).toBeGreaterThanOrEqual(4.5);
			await browser.getByRole('button', { name: 'List', exact: true }).click();
			const rows = browser.locator('.inventory-list > li');
			await expect(rows).toHaveCount(6);
			if (width > 600) {
				const positions = await rows
					.locator('.inventory-view button')
					.evaluateAll((es) => es.map((el) => el.getBoundingClientRect().right));
				expect(Math.max(...positions) - Math.min(...positions)).toBeLessThan(1);
			}
			await rows.nth(1).locator('.inventory-view button').click();
			await page.getByRole('button', { name: 'Back to results' }).click();
			await expect(browser.getByRole('button', { name: 'List', exact: true })).toHaveAttribute('aria-pressed', 'true');
			await browser.locator('.inventory-make-trigger').click();
			await browser.getByRole('searchbox', { name: 'Search makes' }).fill('Exam');
			await browser
				.getByRole('dialog')
				.getByRole('checkbox', { name: /Example Motors/ })
				.check();
			await browser.getByRole('searchbox', { name: 'Search makes' }).fill('North');
			await browser
				.getByRole('dialog')
				.getByRole('checkbox', { name: /Northgate Motors/ })
				.check();
			await browser.getByRole('button', { name: 'Apply filters', exact: true }).click();
			await expect(browser.getByRole('heading', { name: '6 vehicles found', exact: true })).toBeVisible();
			const request = () =>
				page
					.getByTestId('request')
					.textContent()
					.then((text) => JSON.parse(text ?? '{}'));
			expect(await request()).toMatchObject({
				makes: ['Example Motors', 'Northgate Motors'],
				postalCode: '97701',
				maxDistance: 1500,
				minPrice: 10000,
				modelYears: ['2025'],
			});
			await browser.getByRole('combobox', { name: 'Vehicle category' }).selectOption('SEDAN');
			await expect(browser.getByRole('heading', { name: '2 vehicles found', exact: true })).toBeVisible();
			const categorySelect = browser.locator('.inventory-select').first();
			expect(await categorySelect.locator('select').evaluate((el) => getComputedStyle(el).appearance)).toBe('none');
			const box = await categorySelect.boundingBox();
			const arrow = await categorySelect.locator('svg').boundingBox();
			expect((box?.x ?? 0) + (box?.width ?? 0) - (arrow?.x ?? 0) - (arrow?.width ?? 0)).toBeCloseTo(14, 0);
			await browser.getByRole('combobox', { name: 'Budget' }).selectOption('25000');
			await expect(browser.getByRole('heading', { name: 'No inventory matched' })).toBeVisible();
			await browser
				.locator('.inventory-active-filters')
				.getByRole('button', { name: 'Clear filters', exact: true })
				.click();
			await expect(
				browser.getByRole('heading', {
					name: '16 vehicles found',
					exact: true,
				}),
			).toBeVisible();
			expect(await request()).toEqual({
				postalCode: '97701',
				maxDistance: 1500,
			});
			await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
		});
	}
}

test('a failed refinement retains results and the last successful filters', async ({ page }) => {
	await page.setViewportSize({ width: 820, height: 1000 });
	await page.goto('/?inventory&fail');
	await page.getByRole('combobox', { name: 'Vehicle category' }).selectOption('SEDAN');
	await expect(page.getByRole('alert')).toContainText('Previous results are still displayed.');
	await expect(page.locator('.inventory-vehicle')).toHaveCount(12);
	await expect(page.getByRole('combobox', { name: 'Vehicle category' })).toHaveValue('SUV');
});

for (const width of [390, 1440]) {
	test(`Regional inventory uses Portuguese, BRL budgets and preserves the configured location at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 1000 });
		await page.goto('/?inventory&regional');
		const browser = page.locator('.inventory-browser');
		await expect(browser.locator('.inventory-vehicle').first()).toContainText('Example Motors');
		await expect(browser.locator('.inventory-price').first()).toContainText('R$');
		await expect(browser.locator('.inventory-make-trigger')).toHaveCount(0);
		const budget = browser.getByRole('combobox', {
			name: 'Orçamento',
			exact: true,
		});
		await expect(budget.locator('option[value="100000"]')).toContainText('R$');
		await budget.selectOption('100000');
		await expect(page.getByTestId('request')).toContainText('"maxPrice":100000');
		const request = JSON.parse((await page.getByTestId('request').textContent()) ?? '{}');
		expect(request).toMatchObject({
			latitude: -23.5505,
			longitude: -46.6333,
			distanceUnit: 'KILOMETERS',
		});
		await browser.getByRole('button', { name: 'Lista', exact: true }).click();
		await expect(browser.locator('.inventory-vehicle-list').first()).toBeVisible();
		await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
	});
}
