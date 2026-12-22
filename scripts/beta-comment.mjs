import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { dirs, exec } from './release-version.mjs';

const marker = '<!-- openauto:verified-beta -->';

export function betaComment(plan, sha, url) {
	const packages = plan.filter((p) => p.publish);
	assert.ok(packages.length);
	const specs = packages.map(({ name, version }) => {
		assert.ok(dirs.some((dir) => name === '@openautoforum/' + dir.split('/')[1]));
		assert.match(version, /^\d+\.\d+\.\d+-beta\.\d+\.\d+\.g[a-f0-9]{40}$/);
		return name + '@' + version;
	});
	const cli = specs.find((spec) => spec.startsWith('@openautoforum/cli@'));
	const lines = [
		marker,
		'### Beta ready to test',
		'',
		'MCP and OAuth checks passed for `' + sha.slice(0, 12) + '`. [View the Release run](' + url + ').',
		'',
		'Install the exact versions tested in this run in a temporary project.',
		'',
		'```sh',
		'npm install --save-exact ' + specs.join(' '),
		'```',
	];
	if (cli)
		lines.push(
			'',
			'Try the CLI without changing your project.',
			'',
			'```sh',
			'npx --yes ' + cli + ' --version',
			'npx --yes ' + cli + ' start',
			'```',
		);
	lines.push('', 'Before merging, check that the commit above is still the PR head and Release is green.');
	return lines.join('\n');
}

export function postBeta(env, gh = exec) {
	const { GITHUB_REPOSITORY: repo, EXPECTED, PLAN, GITHUB_RUN_ID, GITHUB_SERVER_URL } = env;
	const api = 'repos/' + repo;
	const prs = JSON.parse(
		gh('gh', 'api', api + '/pulls?state=open&base=main&head=' + repo.split('/')[0] + ':changeset-release/main'),
	);
	const pr = prs.find((p) => p.head.repo?.full_name === repo && p.head.sha === EXPECTED);
	if (!pr) return;
	const comments = api + '/issues/' + pr.number + '/comments';
	const pages = JSON.parse(gh('gh', 'api', comments + '?per_page=100', '--paginate', '--slurp'));
	const previous = pages.flat().find((c) => c.user.login === 'github-actions[bot]' && c.body.startsWith(marker));
	const body = betaComment(
		JSON.parse(PLAN),
		EXPECTED,
		GITHUB_SERVER_URL + '/' + repo + '/actions/runs/' + GITHUB_RUN_ID,
	);
	if (previous?.body === body) return;
	const target = previous ? api + '/issues/comments/' + previous.id : comments;
	gh('gh', 'api', target, '--method', previous ? 'PATCH' : 'POST', '-f', 'body=' + body, '--silent');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) postBeta(process.env);
