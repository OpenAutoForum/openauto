#!/usr/bin/env node
import { assertNodeVersion } from './node-version.js';

try {
	assertNodeVersion();
} catch (error) {
	process.stderr.write(`\x1b[31m✗ ${(error as Error).message}\x1b[0m\n`);
	process.exit(1);
}

// Keep server logs quiet so the banner stays readable; LOG_LEVEL still overrides. Set before the server loads.
process.env.LOG_LEVEL ??= 'warn';
const { main } = await import('./cli.js');
const code = await main(process.argv.slice(2), {
	stdout: (line) => process.stdout.write(`${line}\n`),
	stderr: (line) => process.stderr.write(`${line}\n`),
	env: process.env,
	cwd: process.cwd(),
	color: Boolean(process.stderr.isTTY) && !process.env.NO_COLOR,
});
process.exit(code);
