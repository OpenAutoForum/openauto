import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exec } from './release-version.mjs';

for (const { name, version, dir, publish } of JSON.parse(process.env.PLAN)) {
	if (!publish) continue;
	const tag = name + '@' + version;
	const sha = process.env.RELEASE_TARGET;
	const notes = readFileSync(dir + '/CHANGELOG.md', 'utf8')
		.split('\n## ' + version + '\n')[1]
		?.split('\n## ')[0]
		.trim();
	assert.ok(notes, 'Missing changelog for ' + tag);
	const ref = 'refs/tags/' + tag;
	const existing = exec('git', 'ls-remote', '--refs', 'origin', ref);
	if (existing) assert.equal(existing.split('\t')[0], sha, 'Unexpected target for ' + tag);
	if (
		!existing ||
		!JSON.parse(exec('gh', 'release', 'list', '--limit', '100', '--json', 'tagName')).some((r) => r.tagName === tag)
	) {
		exec('gh', 'release', 'create', tag, '--target', sha, '--title', tag, '--notes', notes, '--latest=false');
	}
}
