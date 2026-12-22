import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { exec } from './release-version.mjs';

const cli = '@openautoforum/cli';
export function productBump(releases) {
	const publicChanges = releases.filter((r) => r.name.startsWith('@openautoforum/'));
	const bump = ['major', 'minor', 'patch'].find((type) => publicChanges.some((r) => r.type === type));
	if (!bump || publicChanges.some((r) => r.name === cli && r.type === bump)) return;
	return bump;
}

function version() {
	const dir = mkdtempSync(join(tmpdir(), 'openauto-version-'));
	const status = join(dir, 'status.json');
	const file = '.changeset/openauto-product-version.md';
	let generated = false;
	try {
		exec('pnpm', 'changeset', 'status', '--output', status);
		const bump = productBump(JSON.parse(readFileSync(status, 'utf8')).releases);
		if (bump) {
			writeFileSync(
				file,
				'---\n"' + cli + '": ' + bump + '\n---\n\nUpdate the CLI to include the new Open Auto MCP package versions.\n',
				{ flag: 'wx' },
			);
			generated = true;
		}
		console.log(exec('pnpm', 'changeset', 'version'));
	} finally {
		if (generated) rmSync(file, { force: true });
		rmSync(dir, { recursive: true, force: true });
	}
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) version();
