import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { exec } from './release-version.mjs';

const cli = '@openautoforum/cli';

export function productRelease(plan, read = readFileSync) {
	const product = plan.find((p) => p.name === cli);
	assert.ok(product?.publish, 'A product release requires a new CLI version');
	const tag = cli + '@' + product.version;
	const changes = [];
	const rows = [];
	for (const { name, version, dir, publish, previous } of plan) {
		assert.match(version, /^\d+\.\d+\.\d+$/);
		const url = `https://www.npmjs.com/package/${name}/v/${version}`;
		const change = publish ? `Updated from ${previous}` : 'Unchanged';
		rows.push(`| [\`${name}\`](${url}) | ${version} | ${change} |`);
		if (!publish) continue;
		const notes = read(dir + '/CHANGELOG.md', 'utf8')
			.split('\n## ' + version + '\n')[1]
			?.split('\n## ')[0]
			.trim();
		assert.ok(notes, 'Missing changelog for ' + name + '@' + version);
		changes.push('## ' + name + ' ' + version + '\n\n' + notes);
	}
	const body = [
		...changes,
		'## Quick start\n\n```sh\nnpx ' + tag + ' start\n```',
		'## Package versions\n\n| Package | Version | Change |\n| --- | --- | --- |\n' + rows.join('\n'),
	].join('\n\n');
	return { tag, title: 'Open Auto MCP ' + product.version, body };
}

export function publishProduct(plan, sha, run = exec, read = readFileSync) {
	const { tag, title, body } = productRelease(plan, read);
	const refs = plan.filter((p) => p.publish).map((p) => 'refs/tags/' + p.name + '@' + p.version);
	const existing = new Map(
		run('git', 'ls-remote', '--refs', 'origin', ...refs)
			.split('\n')
			.filter(Boolean)
			.map((line) => line.split('\t').reverse()),
	);
	for (const ref of refs) if (existing.has(ref)) assert.equal(existing.get(ref), sha, 'Unexpected target for ' + ref);
	for (const ref of refs)
		if (!existing.has(ref))
			run('gh', 'api', 'repos/{owner}/{repo}/git/refs', '-f', 'ref=' + ref, '-f', 'sha=' + sha, '--silent');
	// Only the current stable CLI can become Latest, including on reruns.
	assert.equal(
		run('npm', 'view', cli + '@latest', 'version', '--prefer-online'),
		tag.slice(cli.length + 1),
		'A newer release superseded this run',
	);
	const releases = JSON.parse(run('gh', 'release', 'list', '--limit', '100', '--json', 'tagName'));
	if (!releases.some((r) => r.tagName === tag)) {
		run('gh', 'release', 'create', tag, '--verify-tag', '--title', title, '--notes', body, '--latest');
	}
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
	publishProduct(JSON.parse(process.env.PLAN), process.env.RELEASE_TARGET);
