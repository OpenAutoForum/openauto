import { expect, test } from '@playwright/test';

for (const width of [320, 390, 430, 768, 1023]) {
	test(`mobile slides stay within their viewport at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 844 });
		await page.goto('/');
		const slides = page.locator('[data-index]');
		await expect(slides).toHaveCount(6);
		const gallery = slides.first().locator('..');
		// Load lazy images too: their intrinsic dimensions caused the original overflow.
		await slides.locator('img').evaluateAll((images) => {
			for (const image of images) image.setAttribute('loading', 'eager');
		});
		await expect
			.poll(() =>
				slides.locator('img').evaluateAll((images) => images.every((image) => (image as HTMLImageElement).complete)),
			)
			.toBe(true);
		for (let index = 0; index < 6; index++) {
			await gallery.evaluate((element, slideIndex) => {
				element.scrollTo({ left: element.clientWidth * slideIndex });
			}, index);
			await expect
				.poll(() =>
					slides.nth(index).evaluate((slide) => {
						const viewport = slide.parentElement?.getBoundingClientRect();
						const bounds = slide.getBoundingClientRect();
						return viewport && Math.abs(bounds.x - viewport.x) < 1 && Math.abs(bounds.width - viewport.width) < 1;
					}),
				)
				.toBe(true);
			await expect(gallery.locator('..').locator('.bg-info')).toHaveCount(1);
			await expect(gallery.locator('..').getByRole('button').nth(index)).toHaveAttribute('aria-pressed', 'true');
		}
		await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
	});
}

test('desktop arrows and thumbnails select the image within the content area', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1000 });
	await page.goto('/');
	await page.getByRole('button', { name: 'Next image' }).click();
	await expect(page.getByRole('img', { name: 'Demo Vehicle 2 / 6', exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'View image 6', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Next image' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Previous image' }).click();
	const hero = page.getByRole('img', {
		name: 'Demo Vehicle 5 / 6',
		exact: true,
	});
	await expect(hero).toBeVisible();
	const bounds = await hero.boundingBox();
	expect(bounds).not.toBeNull();
	expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(1440);
});

test('missing photos use a contained placeholder', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/?empty');
	await expect(page.locator('[data-index]')).toHaveCount(1);
	await expect(page.getByRole('img', { name: 'Demo Vehicle 1 / 1', exact: true })).toBeVisible();
	await expect.poll(() => page.locator('[data-index]').evaluate((slide) => slide.clientWidth)).toBe(390);
});

test('a touch swipe advances the mobile slide and active dot', async ({ browser, browserName }) => {
	test.skip(browserName !== 'chromium', 'CDP touch injection is specific to Chromium');
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		isMobile: true,
		hasTouch: true,
	});
	const page = await context.newPage();
	await page.goto('http://127.0.0.1:5186/');
	const slide = page.locator('[data-index="0"]');
	await expect(slide).toBeVisible();
	await slide.scrollIntoViewIfNeeded();
	const bounds = await slide.boundingBox();
	const swipeY = (bounds?.y ?? 0) + (bounds?.height ?? 260) / 2;
	const session = await context.newCDPSession(page);
	await session.send('Input.dispatchTouchEvent', {
		type: 'touchStart',
		touchPoints: [{ x: 350, y: swipeY }],
	});
	for (const x of [300, 250, 200, 150, 100, 40]) {
		await session.send('Input.dispatchTouchEvent', {
			type: 'touchMove',
			touchPoints: [{ x, y: swipeY }],
		});
		await page.waitForTimeout(40);
	}
	await session.send('Input.dispatchTouchEvent', {
		type: 'touchEnd',
		touchPoints: [],
	});
	await expect
		.poll(() => page.locator('[data-index="1"]').evaluate((element) => Math.round(element.getBoundingClientRect().x)))
		.toBe(0);
	await expect(page.getByRole('button', { name: 'View image 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await context.close();
});

for (const top of [0, 24, 59]) {
	test(`mobile details respect a ${top}px host safe area without adding duplicate space`, async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.addInitScript((inset) => {
			window.openai = { safeArea: { insets: { top: inset } } };
		}, top);
		await page.goto('/');
		await page.evaluate((inset) => document.documentElement.style.setProperty('--safe-area-top', `${inset}px`), top);
		const frame = page.locator('#root > div');
		await expect
			.poll(() => frame.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingTop)))
			.toBe(top);
		await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight)).toBe(844);
		// Safe area stays outside the scrolling content and follows host updates.
		await page.evaluate(() => document.documentElement.style.setProperty('--safe-area-top', '72px'));
		await expect
			.poll(() => frame.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingTop)))
			.toBe(72);
	});
}

test('desktop details do not inherit mobile safe area padding', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1000 });
	await page.addInitScript(() => {
		window.openai = { safeArea: { insets: { top: 59 } } };
	});
	await page.goto('/');
	const hero = page.getByRole('img', {
		name: 'Demo Vehicle 1 / 6',
		exact: true,
	});
	await expect(hero).toBeVisible();
	const initialTop = await hero.evaluate((element) => element.getBoundingClientRect().top);
	await page.evaluate(() => document.documentElement.style.setProperty('--safe-area-top', '59px'));
	await expect.poll(() => hero.evaluate((element) => element.getBoundingClientRect().top)).toBe(initialTop);
	await expect
		.poll(() => page.locator('#root > div').evaluate((element) => getComputedStyle(element).paddingTop))
		.toBe('0px');
});
