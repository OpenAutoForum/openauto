import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BRAND_DIR = join(ROOT, '.github/assets/brand');

function pngSize(path) {
	const buf = readFileSync(path);
	assert.equal(buf.toString('ascii', 12, 16), 'IHDR', `${path} is not a PNG`);
	return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

test('logo SVGs use a single fill color', () => {
	for (const [file, color] of [
		['logo-white.svg', 'white'],
		['logo-black.svg', 'black'],
		['logo-stacked-white.svg', 'white'],
		['logo-stacked-black.svg', 'black'],
	]) {
		const svg = readFileSync(join(BRAND_DIR, file), 'utf8');
		const fills = new Set([...svg.matchAll(/fill="([^"]+)"/g)].map((m) => m[1]));
		fills.delete('none');
		assert.deepEqual([...fills], [color], file);
	}
});

test('icon is 180x180', () => {
	assert.deepEqual(pngSize(join(BRAND_DIR, 'icon.png')), { width: 180, height: 180 });
});

test('banner is 2560x640 (1280x320 at 2x)', () => {
	assert.deepEqual(pngSize(join(BRAND_DIR, 'banner.png')), { width: 2560, height: 640 });
});

test('social preview is 1280x640', () => {
	assert.deepEqual(pngSize(join(BRAND_DIR, 'social-preview.png')), { width: 1280, height: 640 });
});
