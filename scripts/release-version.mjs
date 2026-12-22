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

function prepare() {
	const { GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_OUTPUT, GITHUB_EVENT_NAME, BETA_RUN } = process.env;
	const beta = GITHUB_EVENT_NAME === 'workflow_run';
	assert.ok(beta || GITHUB_EVENT_NAME === 'workflow_dispatch');
	const packages = [
		'packages/standards',
		'packages/brand-pack',
		'packages/server',
		'packs/example-oem',
		'packages/cli',
	];
	const manifests = packages.map((dir) => JSON.parse(readFileSync(`${dir}/package.json`, 'utf8')));
	const version = manifests[0].version;
	for (const pkg of manifests) assert.equal(pkg.version, version);
	const tree = execFileSync('git', ['write-tree'], { encoding: 'utf8' }).trim();
	let prerelease;
	if (beta) {
		prerelease = candidate(version, tree, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT);
		for (const [i, pkg] of manifests.entries()) {
			pkg.version = prerelease;
			writeFileSync(`${packages[i]}/package.json`, `${JSON.stringify(pkg, null, '\t')}\n`);
		}
	} else {
		assert.match(BETA_RUN, /^[1-9]\d*$/);
		const api = (path) =>
			JSON.parse(execFileSync('gh', ['api', `repos/{owner}/{repo}/actions/${path}`], { encoding: 'utf8' }));
		const run = api(`runs/${BETA_RUN}`);
		checkRun(run, api('workflows/release.yml').id);
		prerelease = candidate(version, tree, run.id, run.run_attempt);
		for (const pkg of manifests) {
			const actual = execFileSync('npm', ['view', `${pkg.name}@beta`, 'version', '--prefer-online'], {
				encoding: 'utf8',
			});
			assert.equal(actual.trim(), prerelease, `Missing matching beta for ${pkg.name}: ${prerelease}`);
		}
	}
	appendFileSync(GITHUB_OUTPUT, `version=${beta ? prerelease : version}\ntag=${beta ? 'beta' : 'latest'}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) prepare();
