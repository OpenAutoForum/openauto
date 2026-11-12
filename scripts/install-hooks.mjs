#!/usr/bin/env node
// `prepare` hook: points git at .githooks, but only inside this repository's own work tree.
// It is a no-op without git or a .git directory (Docker builds, tarball installs).
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function git(...args) {
	return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

try {
	if (realpathSync(git('rev-parse', '--show-toplevel')) === realpathSync(root)) {
		git('config', 'core.hooksPath', '.githooks');
	}
} catch {
	// Not a git work tree, or git is unavailable: nothing to install.
}
