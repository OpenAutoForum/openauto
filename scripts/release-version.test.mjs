import assert from 'node:assert/strict';
import { test } from 'node:test';
import { betaRunId, candidate, checkRun } from './release-version.mjs';

test('beta identifies the exact tree, run and rerun without changing the stable version', () => {
	const tree = 'a'.repeat(40);
	const first = candidate('0.3.0', tree, 123, 1);
	assert.equal(first, `0.3.0-beta.123.1.g${tree}`);
	assert.notEqual(first, candidate('0.3.0', tree, 123, 2));
	assert.notEqual(first, candidate('0.3.0', 'b'.repeat(40), 123, 1));
	assert.throws(() => candidate('0.3.0-beta.2', tree, 123, 1));
	assert.throws(() => candidate('0.3.0', 'main', 123, 1));
});

test('only a successful automatic beta from this workflow can qualify a stable release', () => {
	const ok = { workflow_id: 5, event: 'workflow_run', conclusion: 'success' };
	checkRun(ok, 5);
	assert.throws(() => checkRun(ok, 6));
	assert.throws(() => checkRun({ ...ok, event: 'workflow_dispatch' }, 5));
	assert.throws(() => checkRun({ ...ok, conclusion: 'failure' }, 5));
});

test('stable discovers the successful beta ID only for this version and Git tree', () => {
	const tree = 'a'.repeat(40);
	const tag = candidate('0.3.0', tree, 123, 2);
	assert.equal(betaRunId('0.3.0', tree, tag), '123');
	for (const invalid of [
		'0.3.0',
		'0.3.0-beta.1',
		candidate('0.3.1', tree, 123, 2),
		candidate('0.3.0', 'b'.repeat(40), 123, 2),
		tag.replace('123', 'not-a-run'),
		tag.replace('beta', 'rc'),
	]) {
		assert.throws(() => betaRunId('0.3.0', tree, invalid));
	}
});

import { planRelease, verifyLatest, verifyBetas } from './release-version.mjs';
const packages = ['server', 'cli'].map((name, i) => ({ name, version: '0.2.0', dependencies: i ? ['server'] : [] }));
const cliOnly = planRelease(packages, [packages[0], { ...packages[1], version: '0.3.0' }]);
test('a CLI minor leaves the server untouched and requires the original stable baseline', () => {
	assert.deepEqual(
		cliOnly.filter((p) => p.publish).map((p) => p.name),
		['cli'],
	);
	const latest = { server: '0.2.0', cli: '0.2.0' };
	verifyLatest(cliOnly, latest, true);
	verifyLatest(cliOnly, { ...latest, cli: '0.3.0' }, false);
	assert.throws(() => verifyLatest(cliOnly, { ...latest, server: '0.2.1' }, false));
	assert.throws(() => verifyLatest(cliOnly, { ...latest, cli: '0.3.0' }, true));
	assert.throws(() => planRelease(packages, packages));
	assert.throws(() => planRelease(packages, [{ ...packages[0], version: '0.2.1' }, packages[1]]));
	assert.throws(() => planRelease(packages, [packages[0], { ...packages[1], version: '0.1.0' }]));
});
test('different versions must share the same tested tree, run and attempt', () => {
	const plan = planRelease(packages, [
		{ ...packages[0], version: '0.3.0' },
		{ ...packages[1], version: '0.2.1' },
	]);
	const tree = 'b'.repeat(40);
	const run = { workflow_id: 5, event: 'workflow_run', conclusion: 'success', id: 7, run_attempt: 2 };
	const tags = { server: candidate('0.3.0', tree, 7, 2), cli: candidate('0.2.1', tree, 7, 2) };
	verifyBetas(plan, tags, tree, run, 5);
	assert.throws(() => verifyBetas(plan, { ...tags, cli: candidate('0.2.1', tree, 7, 1) }, tree, run, 5));
});
