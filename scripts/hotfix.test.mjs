import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { baseline, patches, validatePaths } from './hotfix.mjs';
import { manifests } from './release-version.mjs';

const server = '@openautoforum/server';
const cli = '@openautoforum/cli';
const packages = manifests().map((p) => ({ ...p, version: p.name === cli ? '0.3.0' : '0.2.0' }));
test('the stable CLI tag preserves independent versions and exact dependent patches', () => {
	assert.equal(baseline(packages), 'refs/tags/' + cli + '@0.3.0');
	const plan = patches(packages, server);
	assert.deepEqual(
		plan.filter((p) => p.publish).map((p) => [p.name, p.version]),
		[
			[server, '0.2.1'],
			[cli, '0.3.1'],
		],
	);
	assert.throws(() => patches(packages, 'unlisted'));
	const paths = plan.filter((p) => p.publish).flatMap((p) => [p.dir + '/package.json', p.dir + '/CHANGELOG.md']);
	assert.throws(() => validatePaths(paths, plan, server));
	paths.push('packages/server/src/fix.ts');
	validatePaths(paths, plan, server);
	for (const extra of ['.github/workflows/release.yml', 'packages/cli/src/bin.ts', '.changeset/pending.md']) {
		assert.throws(() => validatePaths([...paths, extra], plan, server));
	}
});

test('a reviewed merge keeps pending beta code out of the exact hotfix checkout', (t) => {
	const cwd = mkdtempSync(join(tmpdir(), 'oa-hotfix-'));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	const tool = resolve('scripts/hotfix.mjs');
	const env = {
		...process.env,
		PATH: cwd + ':' + process.env.PATH,
		GITHUB_OUTPUT: join(cwd, 'output'),
		HOTFIX_BRANCH: 'hotfix/server-0.2.1',
	};
	const run = (cmd, ...args) => execFileSync(cmd, args, { cwd, env, encoding: 'utf8', stdio: 'pipe' }).trim();
	const git = (...args) => run('git', ...args);
	const write = (path, data) => writeFileSync(join(cwd, path), data);
	git('init', '-b', 'main');
	git('config', 'user.email', 'test@example.org');
	git('config', 'user.name', 'Test');
	git('config', 'commit.gpgsign', 'false');
	git('config', 'core.hooksPath', '/dev/null');
	git('remote', 'add', 'origin', cwd);
	for (const p of packages) {
		mkdirSync(join(cwd, p.dir, 'src'), { recursive: true });
		write(
			p.dir + '/package.json',
			JSON.stringify({
				name: p.name,
				version: '0.2.0',
				dependencies: Object.fromEntries(p.dependencies.map((d) => [d, 'workspace:*'])),
			}),
		);
		write(p.dir + '/CHANGELOG.md', '# ' + p.name + '\n\n## 0.2.0\n');
	}
	write('packages/server/src/stable.ts', 'stable');
	git('add', '.');
	git('commit', '-m', 'stable');
	git('tag', 'v0.2.0');
	write('packages/server/src/beta.ts', 'pending feature');
	git('add', '.');
	git('commit', '-m', 'beta');
	writeFileSync(join(cwd, 'npm'), '#!/bin/sh\ntest "$1" = view || exit 1\necho 0.2.0\n', { mode: 0o755 });
	run(process.execPath, tool, 'server', 'Production fix');
	write('packages/server/src/fix.ts', 'fix');
	git('add', 'packages');
	git('commit', '-m', 'fix');
	env.HOTFIX_HEAD = git('rev-parse', 'HEAD');
	git('switch', 'main');
	git('merge', '--no-ff', env.HOTFIX_BRANCH, '-m', 'incorporate fix');
	run(process.execPath, tool, '--check');
	run(process.execPath, tool, '--release');
	assert.ok(existsSync(join(cwd, 'packages/server/src/beta.ts')));
	assert.ok(existsSync(join(cwd, 'packages/server/src/fix.ts')));
	git('switch', '--detach', env.HOTFIX_HEAD);
	assert.ok(!existsSync(join(cwd, 'packages/server/src/beta.ts')));
	assert.ok(existsSync(join(cwd, 'packages/server/src/fix.ts')));
	assert.throws(() => run(process.execPath, tool, '--release'));
});
