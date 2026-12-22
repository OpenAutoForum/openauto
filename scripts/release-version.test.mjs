import assert from 'node:assert/strict';
import { test } from 'node:test';
import { candidate, checkRun } from './release-version.mjs';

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
