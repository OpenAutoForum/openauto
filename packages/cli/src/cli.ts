import { createRequire } from 'node:module';
import { join } from 'node:path';
import { type ParseArgsOptionsConfig, parseArgs } from 'node:util';
import { runtimeConfigFromEnv } from '@openautoforum/server';
import { oauthSmoke } from './commands/oauth-smoke.js';
import { smoke } from './commands/smoke.js';
import {
	assertSafeStartOptions,
	type RunningServer,
	type StartDeps,
	type StartOptions,
	start,
} from './commands/start.js';
import { validatePack } from './commands/validate.js';
import { CliError, errorMessage } from './errors.js';
import type { SmokeReport } from './lib/checks.js';
import { killTunnelsNow, openQuickTunnel } from './tunnel.js';

export const DEFAULT_PACK = '@openautoforum/example-oem';
export const DEFAULT_PORT = 3200;

const USAGE = `Usage:
  openauto --version | -v
  openauto start [--pack <pkg>] [--port ${DEFAULT_PORT}] [--locale <tag>] [--tunnel]
                  [--host <addr>] [--base-url <url>] [--tunnel-url <url>]
  openauto pack validate <pkg>
  openauto smoke <url>
  openauto oauth-smoke <url> [--account <email>]

start options:
  --host <addr>      Address to bind (default 127.0.0.1; use 0.0.0.0 in a container). Env: OPENAUTO_HOST
                     With --tunnel only loopback or 0.0.0.0/:: is accepted.
  --base-url <url>   Public URL for OAuth and widgets when hosting behind a proxy.
                     Cannot be combined with --tunnel. Env: BASE_URL
                     A non-loopback base URL requires JWT_SECRET.
  --tunnel-url <url> Public URL of a tunnel you already run to this port; behaves like --tunnel
                     without opening one (pnpm dev --tunnel uses it). Env: OPENAUTO_TUNNEL_URL
  --locale <tag>     Force the conversation language: en, es or pt (e.g. pt-BR). Env: OPEN_AUTO_LOCALE
  --port, --pack     Env fallbacks: PORT, PACK. Mock OAuth secret: JWT_SECRET.
                     Deployment env: OPEN_AUTO_MODULES, DEALER_SEARCH_SCOPE.

<url> is the server base URL; a trailing /mcp is accepted and stripped.`;

export interface CliIo {
	stdout: (line: string) => void;
	stderr: (line: string) => void;
	env: Record<string, string | undefined>;
	cwd: string;
	color?: boolean;
	startServer?: (opts: StartOptions, deps: StartDeps) => Promise<RunningServer>;
	/** Registers the stop request handler and returns its removal. Defaults to SIGINT/SIGTERM. */
	onStop?: (stop: () => void) => () => void;
}

/** First SIGINT/SIGTERM requests a graceful stop; a second one SIGKILLs cloudflared and exits at once. */
function processSignals(stop: () => void): () => void {
	let received = 0;
	const handler = () => {
		received++;
		if (received === 1) return stop();
		killTunnelsNow();
		process.exit(130);
	};
	process.on('SIGINT', handler);
	process.on('SIGTERM', handler);
	return () => {
		process.off('SIGINT', handler);
		process.off('SIGTERM', handler);
	};
}

function parsePort(value: string | undefined): number {
	if (value === undefined || value === '') return DEFAULT_PORT;
	const port = Number(value);
	if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
		throw new CliError(`--port must be a number between 1 and 65535 (got "${value}")`);
	}
	return port;
}

function parseBaseUrl(value: string): string {
	let url: URL | undefined;
	try {
		url = new URL(value);
	} catch {
		// handled below
	}
	if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) {
		throw new CliError(`--base-url must be an absolute http(s) URL (got "${value}")`);
	}
	return value;
}

function parse(args: string[], options: ParseArgsOptionsConfig = {}) {
	try {
		return parseArgs({ args, options, allowPositionals: true, strict: true });
	} catch (error) {
		throw new CliError(`${errorMessage(error)}\n${USAGE}`);
	}
}

function printReport(report: SmokeReport, io: CliIo): number {
	const paint = (code: number, text: string) => (io.color ? `\x1b[${code}m${text}\x1b[0m` : text);
	for (const check of report.checks) {
		const mark = check.ok ? paint(32, '✓') : paint(31, '✗');
		io.stdout(`${mark} ${check.name}${check.detail ? ` — ${check.detail}` : ''}`);
	}
	const failed = report.checks.filter((check) => !check.ok).length;
	io.stdout(report.ok ? 'All checks passed.' : `${failed} check(s) failed.`);
	return report.ok ? 0 : 1;
}

function requireUrl(command: string, positionals: string[]): string {
	const url = positionals[0];
	if (!url) throw new CliError(`Usage: openauto ${command} <url>`);
	try {
		new URL(url);
	} catch {
		throw new CliError(`"${url}" is not a valid URL`);
	}
	return url;
}

async function run(argv: string[], io: CliIo): Promise<number> {
	const [command, ...rest] = argv;
	switch (command) {
		case 'start': {
			const { values } = parse(rest, {
				pack: { type: 'string' },
				port: { type: 'string' },
				locale: { type: 'string' },
				tunnel: { type: 'boolean', default: false },
				host: { type: 'string' },
				'base-url': { type: 'string' },
				'tunnel-url': { type: 'string' },
			});
			const baseUrl = (values['base-url'] as string | undefined) || io.env.BASE_URL || undefined;
			const tunnel = values.tunnel === true;
			if (tunnel && values['base-url'] !== undefined) {
				throw new CliError('--base-url cannot be combined with --tunnel: the tunnel provides the public URL.');
			}
			const tunnelUrl = (values['tunnel-url'] as string | undefined) || io.env.OPENAUTO_TUNNEL_URL || undefined;
			if (tunnelUrl && values['base-url'] !== undefined) {
				throw new CliError('--base-url cannot be combined with --tunnel-url: the tunnel provides the public URL.');
			}
			const host = (values.host as string | undefined) || io.env.OPENAUTO_HOST || undefined;
			const deployment = runtimeConfigFromEnv(io.env);
			const locale = (values.locale as string | undefined) || deployment.locale;
			const opts: StartOptions = {
				pack: (values.pack as string | undefined) || io.env.PACK || DEFAULT_PACK,
				port: parsePort((values.port as string | undefined) ?? io.env.PORT),
				tunnel,
				...(host && { host }),
				// BASE_URL from the environment is ignored with --tunnel (the tunnel URL wins).
				...(tunnelUrl && { tunnelUrl: parseBaseUrl(tunnelUrl) }),
				...(baseUrl && !tunnel && !tunnelUrl && { baseUrl: parseBaseUrl(baseUrl) }),
				...(locale && { locale }),
				...(typeof deployment.modules === 'string' && { modules: deployment.modules }),
				...(deployment.dealerSearchScope !== undefined && { dealerSearchScope: deployment.dealerSearchScope }),
				...(io.env.JWT_SECRET && { jwtSecret: io.env.JWT_SECRET }),
			};
			assertSafeStartOptions(opts);
			const tunnelOptions = {
				// Dev/test overrides, intentionally undocumented: skip the PATH lookup and relocate the download cache.
				forceDownload: io.env.OPENAUTO_CLOUDFLARED_FORCE_DOWNLOAD === '1',
				...(io.env.OPENAUTO_CACHE_DIR && { cacheDir: join(io.env.OPENAUTO_CACHE_DIR, 'bin') }),
				pathEnv: io.env.PATH ?? '',
			};
			// Signal handling is installed before startup so Ctrl+C during the download or tunnel wait cleans up.
			const controller = new AbortController();
			let requestStop: () => void = () => {};
			const stopped = new Promise<undefined>((resolve) => {
				requestStop = () => resolve(undefined);
			});
			const removeListeners = (io.onStop ?? processSignals)(() => {
				controller.abort();
				requestStop();
			});
			try {
				const running = await (io.startServer ?? start)(opts, {
					openTunnel: (localUrl, signal) => {
						io.stdout('Opening a Cloudflare Quick Tunnel (this can take a few seconds)…');
						return openQuickTunnel(localUrl, { ...tunnelOptions, signal });
					},
					signal: controller.signal,
					log: io.stdout,
					warn: (line) => io.stdout(io.color ? `\x1b[33m${line}\x1b[0m` : line),
					cwd: io.cwd,
				});
				const failure = await Promise.race([stopped, running.failed]);
				if (failure) throw failure;
				io.stdout('Stopping…');
				await running.close();
				return 0;
			} finally {
				removeListeners();
			}
		}
		case 'pack': {
			const { positionals } = parse(rest);
			if (positionals[0] !== 'validate' || !positionals[1]) throw new CliError('Usage: openauto pack validate <pkg>');
			const result = await validatePack(positionals[1], io.cwd);
			return printReport(
				{
					ok: result.ok,
					checks: result.ok
						? [{ name: `pack ${positionals[1]} is valid`, ok: true }]
						: result.errors.map((error) => ({ name: error, ok: false })),
				},
				io,
			);
		}
		case 'smoke': {
			const { positionals } = parse(rest);
			return printReport(await smoke(requireUrl('smoke', positionals)), io);
		}
		case 'oauth-smoke': {
			const { positionals, values } = parse(rest, { account: { type: 'string' } });
			return printReport(
				await oauthSmoke(requireUrl('oauth-smoke', positionals), values.account as string | undefined),
				io,
			);
		}
		case '--version':
		case '-v':
			io.stdout(createRequire(import.meta.url)('../package.json').version);
			return 0;
		case undefined:
		case 'help':
		case '--help':
		case '-h':
			io.stdout(USAGE);
			return 0;
		default:
			throw new CliError(`Unknown command "${command}"\n${USAGE}`);
	}
}

/** Runs the CLI and returns the exit code. Errors print as one red line; DEBUG=openauto adds the stack. */
export async function main(argv: string[], io: CliIo): Promise<number> {
	try {
		return await run(argv, io);
	} catch (error) {
		const debug = /\bopenauto\b/.test(io.env.DEBUG ?? '');
		const message =
			error instanceof CliError
				? error.message
				: `Unexpected error: ${errorMessage(error)}${debug ? '' : ' (set DEBUG=openauto for details)'}`;
		const [first, ...more] = message.split('\n');
		io.stderr(io.color ? `\x1b[31m✗ ${first}\x1b[0m` : `✗ ${first}`);
		for (const line of more) io.stderr(line);
		if (debug && error instanceof Error && error.stack) io.stderr(error.stack);
		return error instanceof CliError ? error.exitCode : 1;
	}
}
