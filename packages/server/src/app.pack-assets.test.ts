import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { resetActivePack } from './pack/active-pack.js';
import { testPack } from './test-support/test-pack.js';

const runtime = { baseUrl: 'https://example.test' };
const root = mkdtempSync(join(tmpdir(), 'pack-assets-'));
const assetsDir = join(root, 'assets');
mkdirSync(assetsDir);
writeFileSync(join(assetsDir, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
writeFileSync(join(root, 'outside.txt'), 'outside the assets dir');

afterEach(() => resetActivePack());
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('/pack-assets', () => {
	it('serves files from the active pack assetsDir', async () => {
		const { app } = await createApp({ ...testPack, assetsDir }, runtime);
		const res = await app.fetch(new Request('https://example.test/pack-assets/logo.svg'));
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toBe('image/svg+xml');
		expect(await res.text()).toContain('<svg');
		expect((await app.fetch(new Request('https://example.test/pack-assets/missing.svg'))).status).toBe(404);
	});

	it('sends nosniff and a sandboxing CSP with SVG assets', async () => {
		const { app } = await createApp({ ...testPack, assetsDir }, runtime);
		const res = await app.fetch(new Request('https://example.test/pack-assets/logo.svg'));
		expect(res.status).toBe(200);
		expect(res.headers.get('x-content-type-options')).toBe('nosniff');
		expect(res.headers.get('content-security-policy')).toBe("default-src 'none'; style-src 'unsafe-inline'; sandbox");
		const missing = await app.fetch(new Request('https://example.test/pack-assets/missing.svg'));
		expect(missing.headers.get('x-content-type-options')).toBe('nosniff');
	});

	it('/pack-assets blocks path traversal', async () => {
		const { app } = await createApp({ ...testPack, assetsDir }, runtime);
		const escaped = await app.fetch(new Request(`https://example.test/pack-assets/${join(root, 'outside.txt')}`));
		expect(escaped.status).toBe(403);
		for (const path of [
			'/pack-assets/../outside.txt',
			'/pack-assets/..%2foutside.txt',
			'/pack-assets/%2e%2e%2foutside.txt',
			'/pack-assets/..%5coutside.txt',
		]) {
			const res = await app.fetch(new Request(`https://example.test${path}`));
			expect(res.status).not.toBe(200);
			expect(await res.text()).not.toContain('outside the assets dir');
		}
	});

	it('returns 404 when the pack has no assetsDir', async () => {
		const { app } = await createApp(testPack, runtime);
		expect((await app.fetch(new Request('https://example.test/pack-assets/logo.svg'))).status).toBe(404);
	});
});
