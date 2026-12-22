import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const root = join(import.meta.dirname, '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const published = ['packages/brand-pack', 'packages/cli', 'packages/server', 'packages/standards', 'packs/example-oem'];

test('root LICENSE is the Apache License 2.0', () => {
	assert.match(read('LICENSE'), /Apache License\s+Version 2\.0, January 2004/);
});

for (const dir of published) {
	test(`${dir} ships the root LICENSE and NOTICE under Apache-2.0`, () => {
		const pkg = JSON.parse(read(`${dir}/package.json`));
		assert.equal(pkg.license, 'Apache-2.0');
		assert.ok(pkg.files.includes('THIRD_PARTY_NOTICES.md'));
		assert.ok(pkg.files.includes('LICENSE') && pkg.files.includes('NOTICE'));
		assert.equal(read(`${dir}/LICENSE`), read('LICENSE'));
		assert.equal(read(`${dir}/NOTICE`), read('NOTICE'));
	});
}
