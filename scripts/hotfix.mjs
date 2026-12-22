import assert from 'node:assert/strict';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { exec, manifests, planRelease, registryVersions, verifyLatest } from './release-version.mjs';

const prefix = '@openautoforum/';
const cli = prefix + 'cli';

// Every public package is in the CLI's exact runtime dependency graph. Its tag
// identifies a coherent stable checkout even when individual versions differ.
export function baseline(packages) {
	const version = packages.find((p) => p.name === cli).version;
	return 'refs/tags/' + (version === '0.2.0' ? 'v0.2.0' : cli + '@' + version);
}

export function patches(packages, target) {
	const changed = new Set([target]);
	assert.ok(
		packages.some((p) => p.name === target),
		'Unknown package',
	);
	for (const pkg of packages) if (pkg.dependencies.some((dep) => changed.has(dep))) changed.add(pkg.name);
	assert.ok(changed.has(cli), 'Expected a CLI patch for the latest stable snapshot');
	return planRelease(
		packages,
		packages.map((pkg) =>
			changed.has(pkg.name) ? { ...pkg, version: pkg.version.replace(/\d+$/, (n) => String(Number(n) + 1)) } : pkg,
		),
	);
}

function update(pkg, original, notes, file) {
	if (file === 'package.json') {
		const data = JSON.parse(original);
		data.version = pkg.version;
		return JSON.stringify(data, null, '\t') + '\n';
	}
	const title = '# ' + pkg.name + '\n';
	assert.ok(original.startsWith(title));
	return title + '\n## ' + pkg.version + '\n\n### Patch Changes\n\n- ' + notes + '\n' + original.slice(title.length);
}

async function start() {
	assert.equal(
		exec('git', 'status', '--porcelain', '--untracked-files=no'),
		'',
		'Commit or stash tracked changes first',
	);
	const current = manifests();
	const latest = registryVersions(current, 'latest');
	const base = baseline(current.map((p) => ({ ...p, version: latest[p.name] })));
	exec('git', 'fetch', 'origin', base + ':' + base);
	const packages = manifests(base);
	const ui = createInterface({ input: process.stdin, output: process.stdout });
	try {
		const names = packages.map((p) => p.name.slice(prefix.length));
		const name = process.argv[2] ?? (await ui.question('Package (' + names.join(', ') + '): ')).trim();
		const target = prefix + name;
		const plan = patches(packages, target);
		verifyLatest(plan, latest, true);
		const summary = (process.argv[3] ?? (await ui.question('Short description of the fix: '))).trim();
		assert.match(summary, /^[^\r\n]{1,200}$/);
		const branch = 'hotfix/' + name + '-' + plan.find((p) => p.name === target).version;
		exec('git', 'switch', '-c', branch, base);
		for (const pkg of plan.filter((p) => p.publish)) {
			const notes = pkg.name === target ? summary : 'Update pinned dependencies for ' + target + '.';
			for (const file of ['package.json', 'CHANGELOG.md']) {
				const path = pkg.dir + '/' + file;
				writeFileSync(path, update(pkg, readFileSync(path, 'utf8'), notes, file));
			}
			console.log(pkg.name + ' → ' + pkg.version);
		}
		console.log(
			'Implement the fix in ' +
				plan.find((p) => p.name === target).dir +
				'/src. Sign your commits. Open a PR to main and use Create a merge commit after review. No changeset needed.',
		);
	} finally {
		ui.close();
	}
}

export function validatePaths(paths, plan, target) {
	const src = plan.find((p) => p.name === target).dir + '/src/';
	const required = new Set(
		plan.filter((p) => p.publish).flatMap((p) => [p.dir + '/package.json', p.dir + '/CHANGELOG.md']),
	);
	let source = false;
	for (const path of paths) {
		if (path.startsWith(src)) source = true;
		else assert.ok(required.delete(path), 'Unexpected hotfix path: ' + path);
	}
	assert.ok(source && !required.size, 'Missing source change or patch metadata');
}

export function verifyHotfix(parent, head, branch) {
	const before = manifests(parent);
	const base = baseline(before);
	const packages = manifests(base);
	for (const [i, p] of packages.entries()) assert.equal(p.version, before[i].version, 'Stale hotfix base');
	exec('git', 'merge-base', '--is-ancestor', base, parent);
	exec('git', 'merge-base', '--is-ancestor', base, head);
	assert.equal(exec('git', 'rev-list', '--merges', base + '..' + head), '', 'Do not merge main into a hotfix');
	const target = packages.find((p) => branch.startsWith('hotfix/' + p.name.slice(prefix.length) + '-'))?.name;
	const plan = patches(packages, target);
	const pkg = plan.find((p) => p.name === target);
	assert.equal(branch, 'hotfix/' + target.slice(prefix.length) + '-' + pkg.version);
	const paths = exec('git', 'diff', '--no-renames', '--name-only', '-z', base, head).split('\0').filter(Boolean);
	validatePaths(paths, plan, target);
	for (const p of plan.filter((p) => p.publish)) {
		const path = p.dir + '/package.json';
		const original = exec('git', 'show', base + ':' + path);
		assert.deepEqual(
			JSON.parse(exec('git', 'show', head + ':' + path)),
			JSON.parse(update(p, original, '', 'package.json')),
		);
		const log = exec('git', 'show', head + ':' + p.dir + '/CHANGELOG.md');
		assert.ok(log.startsWith('# ' + p.name + '\n\n## ' + p.version + '\n\n### Patch Changes\n\n- '));
	}
	return plan;
}

function release() {
	const { HOTFIX_HEAD, HOTFIX_BRANCH, GITHUB_OUTPUT } = process.env;
	assert.match(HOTFIX_HEAD, /^[0-9a-f]{40}$/);
	assert.equal(exec('git', 'rev-parse', 'HEAD^2'), HOTFIX_HEAD, 'Hotfix requires a merge commit');
	const plan = verifyHotfix('HEAD^1', HOTFIX_HEAD, HOTFIX_BRANCH);
	for (const [i, p] of manifests().entries()) assert.equal(p.version, plan[i].version);
	verifyLatest(plan, registryVersions(plan, 'latest'), false);
	appendFileSync(GITHUB_OUTPUT, 'plan=' + JSON.stringify(plan) + '\ntag=latest\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	if (process.argv[2] === '--release') release();
	else if (process.argv[2] === '--check') verifyHotfix('HEAD^1', 'HEAD^2', process.env.HOTFIX_BRANCH);
	else await start();
}
