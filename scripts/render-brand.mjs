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

// A family counts as present only if one of its faces actually loaded. document.fonts.check()
// alone is not enough: when the Google Fonts stylesheet itself fails, there are no faces and
// check() returns true.
export function missingFonts(faces, families) {
	const loaded = new Set(faces.filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', '')));
	return families.filter((family) => !loaded.has(family));
}

async function render() {
	const browser = await chromium.launch();
	try {
		for (const { template, out, width, height, scale } of targets) {
			const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
			await page.goto(pathToFileURL(join(BRAND_DIR, 'src', template)).href, { waitUntil: 'networkidle' });
			await page.evaluate(() => document.fonts.ready);
			const faces = await page.evaluate(() => [...document.fonts].map((f) => ({ family: f.family, status: f.status })));
			const missing = missingFonts(faces, ['Bungee Hairline', 'Lato']);
			if (missing.length > 0) {
				throw new Error(
					`${template}: fonts did not load: ${missing.join(', ')} (check network access to Google Fonts)`,
				);
			}
			await page.screenshot({ path: join(BRAND_DIR, out) });
			await page.close();
			console.log(`wrote .github/assets/brand/${out}`);
		}
	} finally {
		await browser.close();
	}
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await render();
