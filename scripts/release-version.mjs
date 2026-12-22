import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function candidate(version, tree, run, attempt) {
	assert.match(version, /^\d+\.\d+\.\d+$/);
	assert.match(tree, /^[a-f0-9]{40}$/);
	assert.match(String(run), /^[1-9]\d*$/);
	assert.match(String(attempt), /^[1-9]\d*$/);
	return `${version}-beta.${run}.${attempt}.g${tree}`;
}

export function checkRun(run, workflow) {
	assert.equal(run.workflow_id, workflow);
	assert.equal(run.event, 'workflow_run');
	assert.equal(run.conclusion, 'success');
}

export function betaRunId(version, tree, tag) {
	const parts = tag.split('.');
	const run = parts.at(-3);
	assert.equal(tag, candidate(version, tree, run, parts.at(-2)), 'The beta must match the merged release tree');
	return run;
}

export const dirs = [
	'packages/standards',
	'packages/brand-pack',
	'packages/server',
	'packs/example-oem',
	'packages/cli',
];
export const exec = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();
export const manifests = (ref) =>
	dirs.map((dir) => {
		const path = dir + '/package.json';
		const pkg = JSON.parse(ref ? exec('git', 'show', ref + ':' + path) : readFileSync(path, 'utf8'));
		assert.equal(pkg.name, '@openautoforum/' + dir.split('/')[1]);
		return {
			dir,
			name: pkg.name,
			version: pkg.version,
			dependencies: Object.keys(pkg.dependencies ?? {}).filter((n) => n.startsWith('@openautoforum/')),
		};
	});

export function planRelease(before, after) {
	const changed = new Set();
	const plan = after.map(({ dir, name, version, dependencies }, i) => {
		const previous = before[i].version;
		assert.equal(before[i].name, name);
		for (const v of [previous, version]) assert.match(v, /^\d+\.\d+\.\d+$/);
		const publish = previous !== version;
		if (publish) {
			assert.ok(version.localeCompare(previous, 'en', { numeric: true }) > 0, 'Version must increase');
			changed.add(name);
		}
		return { dir, name, version, previous, publish, dependencies };
	});
	assert.ok(changed.size, 'No version changes');
	for (const pkg of plan)
		for (const dep of pkg.dependencies) {
			assert.ok(
				plan.some((p) => p.name === dep),
				'Unknown dependency ' + dep,
			);
			assert.ok(pkg.publish || !changed.has(dep), 'Missing dependent bump for ' + pkg.name);
		}
	return plan;
}

export function verifyLatest(plan, latest, beta) {
	for (const p of plan)
		assert.ok(
			latest[p.name] === p.previous || (!beta && latest[p.name] === p.version),
			'Unexpected npm latest for ' + p.name,
		);
}

export function verifyBetas(selected, tags, tree, run, workflow) {
	checkRun(run, workflow);
	for (const p of selected)
		assert.equal(tags[p.name], candidate(p.version, tree, run.id, run.run_attempt), 'Beta mismatch for ' + p.name);
}

export function registryVersions(plan, tag) {
	return Object.fromEntries(
		plan.map(({ name }) => [name, exec('npm', 'view', name + '@' + tag, 'version', '--prefer-online')]),
	);
}

function prepare() {
	const { GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_OUTPUT, GITHUB_EVENT_NAME } = process.env;
	const beta = GITHUB_EVENT_NAME === 'workflow_run';
	assert.ok(beta || ['push', 'workflow_dispatch'].includes(GITHUB_EVENT_NAME));
	const plan = planRelease(manifests(beta ? 'HEAD' : 'HEAD^'), manifests());
	const selected = plan.filter((p) => p.publish);
	verifyLatest(plan, registryVersions(plan, 'latest'), beta);
	const tree = exec('git', 'write-tree');
	if (beta) {
		for (const p of selected) {
			const path = p.dir + '/package.json';
			const pkg = JSON.parse(readFileSync(path, 'utf8'));
			p.version = pkg.version = candidate(p.version, tree, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT);
			writeFileSync(path, JSON.stringify(pkg, null, '\t') + '\n');
		}
	} else {
		const tags = registryVersions(selected, 'beta');
		const runId = betaRunId(selected[0].version, tree, tags[selected[0].name]);
		const api = (path) => JSON.parse(exec('gh', 'api', 'repos/{owner}/{repo}/actions/' + path));
		verifyBetas(selected, tags, tree, api('runs/' + runId), api('workflows/release.yml').id);
	}
	appendFileSync(GITHUB_OUTPUT, 'plan=' + JSON.stringify(plan) + '\ntag=' + (beta ? 'beta' : 'latest') + '\n');
	for (const p of selected) console.log(p.name + '@' + p.version);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) prepare();
