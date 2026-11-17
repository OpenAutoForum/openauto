// Renders the README banner and the GitHub social preview from the HTML
// templates in .github/assets/brand/src. Needs network for Google Fonts.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(new URL('../e2e/apps/package.json', import.meta.url));
const { chromium } = require('@playwright/test');

const BRAND_DIR = fileURLToPath(new URL('../.github/assets/brand/', import.meta.url));

const targets = [
	{ template: 'banner.html', out: 'banner.png', width: 1280, height: 320, scale: 2 },
	{ template: 'social-preview.html', out: 'social-preview.png', width: 1280, height: 640, scale: 1 },
];

const browser = await chromium.launch();
try {
	for (const { template, out, width, height, scale } of targets) {
		const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
		await page.goto(pathToFileURL(join(BRAND_DIR, 'src', template)).href, { waitUntil: 'networkidle' });
		await page.evaluate(() => document.fonts.ready);
		const loaded = await page.evaluate(
			() => document.fonts.check('16px "Bungee Hairline"') && document.fonts.check('16px Lato'),
		);
		if (!loaded) throw new Error(`${template}: web fonts did not load (check network access to Google Fonts)`);
		await page.screenshot({ path: join(BRAND_DIR, out) });
		await page.close();
		console.log(`wrote .github/assets/brand/${out}`);
	}
} finally {
	await browser.close();
}
