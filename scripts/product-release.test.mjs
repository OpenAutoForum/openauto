import assert from 'node:assert/strict';
import { test } from 'node:test';
import { productRelease, publishProduct } from './github-release.mjs';
import { productBump } from './version-packages.mjs';

const cli = '@openautoforum/cli';
const server = '@openautoforum/server';
const plan = [
	{ name: '@openautoforum/standards', version: '0.2.0', publish: false },
	{ name: server, dir: 'packages/server', version: '0.3.0', previous: '0.2.0', publish: true },
	{ name: cli, dir: 'packages/cli', version: '0.4.0', previous: '0.3.0', publish: true },
];
const read = (path) =>
	'# Package\n\n## ' + (path.includes('cli') ? '0.4.0' : '0.3.0') + '\n\n- ' + path + '\n\n## 0.1.0\n\n- old note';

test('CLI follows the largest public bump only when Changesets needs an override', () => {
	const patch = { name: cli, type: 'patch' };
	assert.equal(productBump([patch, { name: server, type: 'minor' }]), 'minor');
	assert.equal(
		productBump([
			{ name: cli, type: 'minor' },
			{ name: server, type: 'major' },
		]),
		'major',
	);
	assert.equal(
		productBump([patch, { name: server, type: 'patch' }, { name: '@openauto/internal', type: 'major' }]),
		undefined,
	);
	assert.equal(productBump([{ name: cli, type: 'minor' }]), undefined);
	assert.equal(productBump([]), undefined);
});

test('one product page shows every tested package and only current notes', () => {
	const { body, title, tag } = productRelease(plan, read);
	assert.equal(title, 'Open Auto MCP 0.4.0');
	assert.equal(tag, cli + '@0.4.0');
	assert.ok(body.includes('npx ' + tag + ' start'));
	assert.ok(body.includes('standards/v/0.2.0'));
	assert.ok(body.includes('packages/server/CHANGELOG.md'));
	assert.ok(body.includes('packages/cli/CHANGELOG.md'));
	assert.ok(!body.includes('old note'));
	assert.throws(() => productRelease(plan, () => ''));
	assert.throws(() => productRelease(plan.slice(0, 2), read));
});

test('create two exact tags and one Latest release, tolerate retries and reject stale runs', () => {
	const writes = [];
	const refs = [];
	const releases = [];
	let latest = '0.4.0';
	function run(cmd, ...args) {
		if (cmd === 'git') return refs.join('\n');
		if (cmd === 'npm') return latest;
		if (args[1] === 'list') return JSON.stringify(releases);
		writes.push(args);
		if (args[0] === 'api') refs.push('sha\t' + args[3].slice(4));
		else releases.push({ tagName: args[2] });
	}
	publishProduct(plan, 'sha', run, read);
	assert.deepEqual(refs, ['sha\trefs/tags/' + server + '@0.3.0', 'sha\trefs/tags/' + cli + '@0.4.0']);
	assert.equal(writes.length, 3);
	assert.ok(writes[2].includes('--latest'));
	publishProduct(plan, 'sha', run, read);
	assert.throws(() => publishProduct(plan, 'other', run, read));
	latest = '0.5.0';
	assert.throws(() => publishProduct(plan, 'sha', run, read));
	assert.equal(writes.length, 3);
});
