import assert from 'node:assert/strict';
import { test } from 'node:test';
import { betaComment, postBeta } from './beta-comment.mjs';

const version = '0.3.0-beta.123.1.g' + 'a'.repeat(40);
const plan = [
	{ name: '@openautoforum/server', version: '0.2.0', publish: false },
	{ name: '@openautoforum/cli', version, publish: true },
];
const env = {
	GITHUB_REPOSITORY: 'owner/repo',
	EXPECTED: 'b'.repeat(40),
	PLAN: JSON.stringify(plan),
	GITHUB_RUN_ID: '123',
	GITHUB_SERVER_URL: 'https://github.com',
};
const pr = { number: 31, head: { repo: { full_name: env.GITHUB_REPOSITORY }, sha: env.EXPECTED } };
test('commands pin only published versions and reject unexpected package data', () => {
	const body = betaComment(plan, env.EXPECTED, 'url');
	assert.ok(body.includes('npm install --save-exact @openautoforum/cli@' + version));
	assert.ok(body.includes('npx --yes @openautoforum/cli@' + version + ' --version'));
	assert.ok(!body.includes('server'));
	assert.throws(() => betaComment([{ ...plan[1], version: 'latest' }], env.EXPECTED, 'url'));
	assert.throws(() => betaComment([{ ...plan[1], name: 'other' }], env.EXPECTED, 'url'));
});

function simulate(pulls, comments) {
	const writes = [];
	const reads = [pulls, [comments]];
	postBeta(env, (...args) => {
		if (args.includes('--method')) writes.push(args);
		else return JSON.stringify(reads.shift());
	});
	return writes;
}
test('skip stale heads, forks and closed PRs', () => {
	for (const pulls of [
		[],
		[{ ...pr, head: { ...pr.head, sha: 'old' } }],
		[{ ...pr, head: { ...pr.head, repo: { full_name: 'fork/repo' } } }],
	]) {
		assert.deepEqual(simulate(pulls, []), []);
	}
});
test('update only our own marker, never duplicate an identical comment', () => {
	const first = simulate([pr], [])[0];
	assert.ok(first.includes('POST'));
	const body = first.find((arg) => arg.startsWith('body=')).slice(5);
	assert.ok(body.includes('/owner/repo/actions/runs/123'));
	const human = { id: 1, user: { login: 'reviewer' }, body };
	const bot = { id: 2, user: { login: 'github-actions[bot]' }, body };
	assert.ok(simulate([pr], [human])[0].includes('POST'));
	assert.deepEqual(simulate([pr], [bot]), []);
	const update = simulate([pr], [human, { ...bot, body: body + ' old' }])[0];
	assert.ok(update.includes('PATCH'));
	assert.ok(update.includes('repos/owner/repo/issues/comments/2'));
});
