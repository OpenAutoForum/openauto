import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BRAND_DIR = join(ROOT, '.github/assets/brand');

const TRADEMARK =
	'Open Auto and the Open Auto logo are trademarks of Open Auto, Inc. and are not licensed under Apache 2.0.';

const read = (file) => readFileSync(join(ROOT, file), 'utf8');

// Every image path in a markdown file that points into the brand folder, resolved from that file.
function brandRefs(file) {
	const refs = [...read(file).matchAll(/(?:src|srcset)="([^"]+)"|!\[[^\]]*\]\(([^)\s]+)\)/g)]
		.map((m) => m[1] ?? m[2])
		.filter((p) => p.includes('assets/brand/'));
	return refs.map((p) => resolve(ROOT, dirname(file), p));
}

const markdownFiles = () => [
	'README.md',
	'CONTRIBUTING.md',
	...readdirSync(join(ROOT, 'docs'))
		.filter((f) => f.endsWith('.md'))
		.map((f) => `docs/${f}`),
];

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

test('README opens with the banner linked to the site', () => {
	const top = read('README.md').split('\n## ')[0];
	assert.match(
		top,
		/href="https:\/\/www\.openautoforum\.org\/"[^>]*>\s*<img [^>]*src="\.github\/assets\/brand\/banner\.png"/,
	);
});

test('trademark sentence is in README and NOTICE', () => {
	for (const file of ['README.md', 'NOTICE']) assert.ok(read(file).includes(TRADEMARK), file);
});

test('every referenced brand asset exists', () => {
	for (const file of markdownFiles()) {
		for (const path of brandRefs(file)) assert.ok(existsSync(path), `${file} -> ${path}`);
	}
});

test('docs start with a theme-aware logo header linked to the README', () => {
	for (const file of [
		'CONTRIBUTING.md',
		'docs/create-a-pack.md',
		'docs/create-a-demo-prompt.md',
		'docs/brand.md',
		'docs/development.md',
	]) {
		const head = read(file).slice(0, 600);
		assert.match(head, /^<a href="(\.\.\/)?README\.md"><picture>/, file);
		assert.match(head, /prefers-color-scheme: dark\)" srcset="[^"]*logo-white\.svg"/, file);
		assert.match(head, /<img [^>]*src="[^"]*logo-black\.svg"/, file);
	}
});

test('README badges use the brand colors', () => {
	const badges = [...read('README.md').matchAll(/https:\/\/img\.shields\.io\/badge\/[^"]+/g)].map((m) => m[0]);
	assert.ok(badges.length > 0);
	for (const url of badges) assert.match(url, /-FFCC00\?labelColor=000000$/, url);
});

test('brand page names the pack theme fields by their schema path', () => {
	const md = read('docs/brand.md');
	for (const field of ['theme.primaryColor', 'theme.accentColor', 'theme.logoUrl'])
		assert.ok(md.includes(field), field);
});
