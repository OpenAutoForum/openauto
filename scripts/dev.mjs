#!/usr/bin/env node
// pnpm dev [start options]: builds once, rebuilds on change (turbo watch) and restarts the server (node --watch).
// With --tunnel, one Cloudflare Quick Tunnel and one JWT secret stay up across restarts, so the MCP URL and
// connector sign-ins survive code changes. Every other option goes to `openauto start` unchanged.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = join(import.meta.dirname, '..');
const args = process.argv.slice(2).filter((arg) => arg !== '--');
const tunnel = args.includes('--tunnel');
const startArgs = args.filter((arg) => arg !== '--tunnel');

function portFrom(list) {
	const i = list.findIndex((arg) => arg === '--port' || arg.startsWith('--port='));
	if (i === -1) return process.env.PORT ?? '3200';
	return list[i].includes('=') ? list[i].slice('--port='.length) : list[i + 1];
}

if (spawnSync('pnpm', ['build'], { cwd: root, stdio: 'inherit' }).status !== 0) process.exit(1);

const env = { ...process.env };
let quickTunnel;
if (tunnel) {
	const { openQuickTunnel } = await import(pathToFileURL(join(root, 'packages/cli/dist/tunnel.js')).href);
	console.log('Opening a Cloudflare Quick Tunnel (kept open while pnpm dev runs)…');
	quickTunnel = await openQuickTunnel(`http://127.0.0.1:${portFrom(startArgs)}`);
	env.OPENAUTO_TUNNEL_URL = quickTunnel.url;
	env.JWT_SECRET ??= randomBytes(32).toString('hex');
}

const children = [
	spawn('pnpm', ['exec', 'turbo', 'watch', 'build', '--output-logs=errors-only'], {
		cwd: root,
		stdio: ['ignore', 'inherit', 'inherit'],
	}),
	spawn(process.execPath, ['--watch', join(root, 'packages/cli/dist/bin.js'), 'start', ...startArgs], {
		cwd: root,
		stdio: 'inherit',
		env,
	}),
];

let stopping = false;
async function stop(code) {
	if (stopping) return;
	stopping = true;
	for (const child of children) if (child.exitCode === null) child.kill('SIGTERM');
	await quickTunnel?.close();
	process.exit(code);
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
quickTunnel?.exited?.then(() => {
	console.error('The tunnel stopped; run pnpm dev --tunnel again for a new URL.');
	stop(1);
});
for (const child of children) child.on('exit', (code) => stop(code ?? 1));
