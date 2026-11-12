#!/usr/bin/env node
// Runs the visual widget tests inside the official Playwright image so baselines match CI (same Chromium, fonts
// and OS). Runs in the host's native architecture (set DOCKER_PLATFORM=linux/amd64 to force one; emulated
// Chromium crashes under Colima/qemu). Usage: pnpm test:apps:visual:docker [--update]
//   --update  regenerate the baselines in e2e/apps/tests/__screenshots__
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const snapshots = resolve(root, 'e2e/apps/tests/__screenshots__');
const version = JSON.parse(readFileSync(resolve(root, 'e2e/apps/package.json'), 'utf8')).devDependencies[
	'@playwright/test'
];
const image = `mcr.microsoft.com/playwright:v${version}-noble`;
const update = process.argv.includes('--update');
mkdirSync(snapshots, { recursive: true });

// The repo is copied (minus host node_modules/dist) so Linux dependencies never touch the working tree.
const script = [
	'set -euo pipefail',
	'status=0',
	'mkdir /work && cd /src',
	'tar -c --exclude=node_modules --exclude=dist --exclude=.turbo --exclude="*.tsbuildinfo" --exclude=.superpowers --exclude=test-results --exclude=.git . | tar -x -C /work',
	'cd /work',
	'npm install -g pnpm@10.15.1 >/dev/null',
	'pnpm install --frozen-lockfile',
	'pnpm build',
	'mkdir -p e2e/apps/tests/__screenshots__ && cp -R /snapshots/. e2e/apps/tests/__screenshots__/',
	`cd e2e/apps && pnpm run ${update ? 'test:e2e:visual:update' : 'test:e2e:visual'} || status=$?`,
	'cp -R tests/__screenshots__/. /snapshots/',
	'exit $status',
].join('\n');

const result = spawnSync(
	'docker',
	[
		'run',
		'--rm',
		...(process.env.DOCKER_PLATFORM ? ['--platform', process.env.DOCKER_PLATFORM] : []),
		'--ipc=host',
		'-v',
		`${root}:/src:ro`,
		'-v',
		`${snapshots}:/snapshots`,
		image,
		'bash',
		'-c',
		script,
	],
	{ stdio: 'inherit' },
);
process.exit(result.status ?? 1);
