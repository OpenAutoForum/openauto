import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { validatePack } from './validate.js';

let dir: string;

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), 'openauto-validate-'));
	await writeFile(
		join(dir, 'broken-pack.mjs'),
		`export default { apiVersion: 1, config: { id: 'broken', name: 'Broken', kind: 'oem', modules: ['inventory'], market: { currency: 42 } }, providers: {} };\n`,
	);
	await writeFile(
		join(dir, 'french-pack.mjs'),
		`import pack from '${import.meta.resolve('@openautoforum/example-oem')}';\nexport default { ...pack, config: { ...pack.config, defaultLocale: 'fr-FR', locales: ['fr-FR'] } };\n`,
	);
	// An import-only package (no `require` condition) installed in the user's project.
	const pkgDir = join(dir, 'node_modules', '@demo', 'import-only-pack');
	await mkdir(join(pkgDir, 'dist'), { recursive: true });
	await writeFile(
		join(pkgDir, 'package.json'),
		JSON.stringify({ name: '@demo/import-only-pack', type: 'module', exports: { '.': { import: './dist/pack.js' } } }),
	);
	await writeFile(join(pkgDir, 'dist', 'pack.js'), `export default { apiVersion: 99 };\n`);
});
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('validatePack', () => {
	it('pack validate reports the zod path for a broken pack', async () => {
		const result = await validatePack('./broken-pack.mjs', dir);
		expect(result.ok).toBe(false);
		expect(result.errors.some((error) => error.startsWith('config.market.currency:'))).toBe(true);
	});

	it('rejects a pack locale the server has no UI language for', async () => {
		const result = await validatePack('./french-pack.mjs', dir);
		expect(result.ok).toBe(false);
		expect(result.errors).toContain(
			'config.defaultLocale: Unsupported locale "fr-FR". Supported languages: en, es, pt (e.g. en-US, es-MX, pt-BR).',
		);
	});

	it('accepts the example pack', async () => {
		expect(await validatePack('@openautoforum/example-oem')).toEqual({ ok: true, errors: [] });
	});

	it('reports a pack that cannot be found', async () => {
		const result = await validatePack('@openautoforum/does-not-exist', dir);
		expect(result.ok).toBe(false);
		expect(result.errors[0]).toContain('@openautoforum/does-not-exist');
	});

	it('resolves an import-only package from the cwd', async () => {
		const result = await validatePack('@demo/import-only-pack', dir);
		expect(result.ok).toBe(false);
		expect(result.errors[0]).toContain('apiVersion 99 is not supported');
	});
});
