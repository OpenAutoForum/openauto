import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
	await page.route('**/__built/*', async (route) => {
		const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
		await route.fulfill({
			body: await readFile(resolve('dist/widget-ui', name)),
			contentType: name.endsWith('.css') ? 'text/css' : 'application/javascript',
		});
	});
});

for (const width of [320, 390, 1280]) {
	for (const theme of ['light', 'dark'] as const) {
		for (const locale of ['pt-BR', 'en-US'] as const) {
			test(`${width}px/${theme}/${locale}: registered vehicles and service actions are discoverable`, async ({
				page,
				browserName,
			}, testInfo) => {
				await page.setViewportSize({ width, height: 844 });
				await page.goto(
					`/scheduler.html?widget=vehicle-list&built=1&state=multiple-vehicles&theme=${theme}&locale=en-US&conversationLocale=${locale}`,
				);
				const ui = page.frameLocator('#widget');
				const rows = ui.getByRole('listitem');
				await expect(rows).toHaveCount(2);
				await expect(ui.locator('html')).toHaveAttribute('data-theme', theme);
				const first = await rows.nth(0).boundingBox();
				const second = await rows.nth(1).boundingBox();
				if (!first || !second) throw new Error('Both vehicles must be visible');
				expect(second.x).toBe(first.x);
				expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
				// Both vehicles and their controls appear without a swipe or scroll.
				expect(second.y + second.height).toBeLessThanOrEqual(844);
				const dimensions = await ui.locator('html').evaluate((element) => ({
					width: element.clientWidth,
					scroll: element.scrollWidth,
				}));
				expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width);
				const headings = rows.getByRole('heading');
				await expect(headings.nth(1)).toHaveText(
					'2026 Example Motors Lumora One Adventure Edition Long Range Special Package 4x4',
				);
				for (const heading of await headings.all()) {
					const size = await heading.evaluate((element) => ({
						width: element.clientWidth,
						scroll: element.scrollWidth,
						overflow: getComputedStyle(element).textOverflow,
					}));
					expect(size.scroll).toBeLessThanOrEqual(size.width);
					expect(size.overflow).not.toBe('ellipsis');
				}
				const label = locale === 'pt-BR' ? 'Consultar serviços' : 'Check Services';
				for (let index = 0; index < 2; index++) {
					const action = rows.nth(index).getByRole('button');
					await expect(action).toHaveText(label);
					await expect(action).toHaveAccessibleName(
						new RegExp(`${label}.*Example Motors ${index === 0 ? 'Kestrix' : 'Lumora One'}`, 'i'),
					);
					const box = await action.boundingBox();
					if (!box) throw new Error('Service action must be visible');
					expect(box.height).toBeGreaterThanOrEqual(44);
					expect(box.width).toBeGreaterThanOrEqual(44);
					const appearance = await action.evaluate((element) => {
						const row = element.closest('li');
						if (!row) throw new Error('Service action must belong to a vehicle');
						return {
							background: getComputedStyle(element).backgroundColor,
							text: getComputedStyle(element).color,
							row: getComputedStyle(row).backgroundColor,
						};
					});
					expect(appearance.background).not.toBe('rgba(0, 0, 0, 0)');
					expect(appearance.background).not.toBe(appearance.row);
					expect(appearance.background).not.toBe(appearance.text);
					await expect
						.poll(() =>
							action.evaluate((element) => {
								const style = getComputedStyle(element);
								const canvas = document.createElement('canvas');
								canvas.width = canvas.height = 1;
								const context = canvas.getContext('2d');
								if (!context) throw new Error('Canvas unavailable');
								const luminance = (color: string) => {
									context.fillStyle = color;
									context.fillRect(0, 0, 1, 1);
									const rgb = context.getImageData(0, 0, 1, 1).data;
									const linear = Array.from(rgb)
										.slice(0, 3)
										.map((value) => {
											const channel = value / 255;
											return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
										});
									return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
								};
								const text = luminance(style.color);
								const background = luminance(style.backgroundColor);
								return (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05);
							}),
						)
						.toBeGreaterThanOrEqual(4.5);
				}
				if (width === 390 && locale === 'pt-BR') {
					await page.screenshot({
						path: testInfo.outputPath('vehicles.png'),
						animations: 'disabled',
					});
				}
				// Keyboard navigation must expose focus and activate the intended vehicle.
				const firstAction = rows.nth(0).getByRole('button');
				await page.keyboard.press('Tab');
				await firstAction.focus();
				await expect(firstAction).toBeFocused();
				await expect(firstAction).toHaveCSS('outline-style', 'solid');
				await expect(firstAction).toHaveCSS('outline-width', '2px');
				// Safari uses Option+Tab to include buttons with its default keyboard settings.
				await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
				await expect(rows.nth(1).getByRole('button')).toBeFocused();
				await page.keyboard.press('Enter');
				await expect
					.poll(() =>
						page.evaluate(() => {
							const host = (
								window as unknown as {
									schedulerHost: {
										messages: Array<{ content: Array<{ text: string }> }>;
									};
								}
							).schedulerHost;
							return host.messages[0]?.content[0]?.text;
						}),
					)
					.toContain('2026 Example Motors Lumora One Adventure Edition');
				await firstAction.click();
				await expect
					.poll(() =>
						page.evaluate(() => {
							const host = (
								window as unknown as {
									schedulerHost: {
										messages: Array<{ content: Array<{ text: string }> }>;
									};
								}
							).schedulerHost;
							return host.messages[1]?.content[0]?.text;
						}),
					)
					.toContain('2026 Example Motors Kestrix');
			});
		}
	}
}

test.describe('touch interaction', () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
	for (const theme of ['light', 'dark']) {
		test(`tap each vehicle service action in ${theme} theme`, async ({ page }) => {
			await page.goto(
				`/scheduler.html?widget=vehicle-list&built=1&state=multiple-vehicles&theme=${theme}&conversationLocale=pt-BR`,
			);
			const buttons = page.frameLocator('#widget').getByRole('button');
			await expect(buttons).toHaveCount(2);
			await buttons.nth(0).tap();
			await buttons.nth(1).tap();
			await expect
				.poll(() =>
					page.evaluate(() => {
						const host = (
							window as unknown as {
								schedulerHost: {
									messages: Array<{ content: Array<{ text: string }> }>;
								};
							}
						).schedulerHost;
						return host.messages.map((message) => message.content[0]?.text);
					}),
				)
				.toEqual([
					expect.stringContaining('2026 Example Motors Kestrix'),
					expect.stringContaining('2026 Example Motors Lumora One Adventure Edition'),
				]);
		});
	}
});
