import { randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import { createAdaptorServer } from '@hono/node-server';
import { BrandPackError, isSupportedLocale, loadBrandPack, unsupportedLocaleMessage } from '@openautoforum/brand-pack';
import { createApp as serverCreateApp } from '@openautoforum/server';
import { CliError, interrupted } from '../errors.js';
import { renderBanner } from '../lib/banner.js';
import { isLoopbackHost, isWildcardHost } from '../lib/hosts.js';
import { importPack } from '../lib/pack-loader.js';
import { assertPortFree, portInUseError } from '../lib/port.js';
import { type HealthProbe, publicHealthProbe } from '../lib/probe.js';
import { assertNodeVersion } from '../node-version.js';
import { describeExit, openQuickTunnel, type QuickTunnel } from '../tunnel.js';

/** Default bind address: loopback only. With --tunnel, cloudflared is the sole public entry point. */
export const LISTEN_HOST = '127.0.0.1';

export interface StartOptions {
	pack: string;
	port: number;
	/** Forces the conversation locale (--locale, OPEN_AUTO_LOCALE). */
	locale?: string;
	/** Comma-separated module ids (OPEN_AUTO_MODULES); defaults to the pack's modules. */
	modules?: string;
	/** Dealer search scope (DEALER_SEARCH_SCOPE). */
	dealerSearchScope?: string;
	tunnel: boolean;
	/**
	 * Public URL of a tunnel you already run to this server (`pnpm dev --tunnel` keeps one open across restarts).
	 * Behaves like --tunnel without opening one.
	 */
	tunnelUrl?: string;
	/** Address to bind; defaults to loopback. Use 0.0.0.0 inside a container. */
	host?: string;
	/** Public URL used for OAuth and widgets when not tunnelling (e.g. behind a reverse proxy). */
	baseUrl?: string;
	/** Mock OAuth signing secret. With --tunnel and no value, a random per-run secret is generated. */
	jwtSecret?: string;
}

export interface StartDeps {
	openTunnel?: (localUrl: string, signal?: AbortSignal) => Promise<QuickTunnel>;
	createApp?: typeof serverCreateApp;
	/** Readiness probe against the public URL; defaults to an HTTPS GET resolved through public DNS. */
	probe?: HealthProbe;
	readinessTimeoutMs?: number;
	signal?: AbortSignal;
	log?: (line: string) => void;
	/** Non-fatal warnings (the CLI prints them in yellow). Defaults to `log`. */
	warn?: (line: string) => void;
	cwd?: string;
}

export interface RunningServer {
	url: string;
	close(): Promise<void>;
	/** Resolves (after the server has been closed) if the tunnel dies while running; never resolves otherwise. */
	failed: Promise<CliError>;
}

function listen(server: Server, port: number, host: string): Promise<void> {
	return new Promise((resolve, reject) => {
		const onError = (error: NodeJS.ErrnoException) =>
			reject(
				error.code === 'EADDRINUSE'
					? portInUseError(port)
					: new CliError(`Could not listen on port ${port}: ${error.message}`),
			);
		server.once('error', onError);
		server.listen(port, host, () => {
			server.off('error', onError);
			resolve();
		});
	});
}

function closeServer(server: Server): Promise<void> {
	return new Promise((resolve) => {
		server.close(() => resolve());
		server.closeAllConnections();
	});
}

const sleep = (ms: number, signal?: AbortSignal) =>
	new Promise<void>((resolve) => {
		const timer = setTimeout(resolve, ms);
		signal?.addEventListener(
			'abort',
			() => {
				clearTimeout(timer);
				resolve();
			},
			{ once: true },
		);
	});

export const NOT_REACHABLE_YET_WARNING =
	"The public URL is not reachable from this machine yet. It usually works within a minute. If ChatGPT can't connect, wait and retry.";

/**
 * Polls the public /health until it answers 200. Returns false on timeout instead of failing: DNS lag or a
 * network that blocks outbound DNS can hide a tunnel that ChatGPT reaches fine.
 */
async function waitUntilReachable(
	url: string,
	probe: HealthProbe,
	timeoutMs: number,
	signal?: AbortSignal,
): Promise<boolean> {
	const deadline = Date.now() + timeoutMs;
	let delay = 250;
	while (Date.now() < deadline) {
		if (signal?.aborted) throw interrupted();
		try {
			const status = await probe(`${url}/health`, Math.max(1, Math.min(5000, deadline - Date.now())), signal);
			if (status === 200) return true;
		} catch {
			// Not reachable yet; retry until the deadline.
		}
		await sleep(Math.min(delay, Math.max(0, deadline - Date.now())), signal);
		delay = Math.min(delay * 2, 2000);
	}
	if (signal?.aborted) throw interrupted();
	return false;
}

export const EPHEMERAL_SECRET_NOTICE =
	'Using a random per-run JWT secret: connector sign-ins do not survive a restart. Set JWT_SECRET to keep them.';

/** Rejects option combinations that would expose the server unsafely or silently ignore a setting. */
export function assertSafeStartOptions(opts: StartOptions): void {
	if (opts.locale !== undefined && !isSupportedLocale(opts.locale)) {
		throw new CliError(`--locale: ${unsupportedLocaleMessage(opts.locale)}`);
	}
	if (opts.tunnel && opts.tunnelUrl !== undefined) {
		throw new CliError('--tunnel-url cannot be combined with --tunnel: use one tunnel.');
	}
	const tunnelMode = opts.tunnel || opts.tunnelUrl !== undefined;
	if (tunnelMode && opts.host !== undefined && !isLoopbackHost(opts.host) && !isWildcardHost(opts.host)) {
		throw new CliError(
			`--tunnel cannot be combined with --host ${opts.host}: the tunnel connects to loopback. Use 127.0.0.1 (the default) or 0.0.0.0.`,
		);
	}
	if (!tunnelMode && opts.baseUrl && !opts.jwtSecret) {
		const { hostname } = new URL(opts.baseUrl);
		if (!isLoopbackHost(hostname)) {
			throw new CliError(
				`JWT_SECRET is required when the base URL is not loopback (${hostname}): the built-in demo secret is public. Set it, e.g. JWT_SECRET=$(openssl rand -hex 32).`,
			);
		}
	}
}

export async function start(opts: StartOptions, deps: StartDeps = {}): Promise<RunningServer> {
	const { openTunnel = openQuickTunnel, createApp = serverCreateApp, log = console.log, signal } = deps;
	const warn = deps.warn ?? log;
	const checkAborted = () => {
		if (signal?.aborted) throw interrupted();
	};
	assertNodeVersion();
	assertSafeStartOptions(opts);

	const pack = await importPack(opts.pack, deps.cwd);
	try {
		loadBrandPack(pack);
	} catch (error) {
		if (error instanceof BrandPackError) throw new CliError(`Brand pack "${opts.pack}" is invalid: ${error.message}`);
		throw error;
	}
	checkAborted();

	const host = opts.host ?? LISTEN_HOST;
	await assertPortFree(opts.port, host);
	checkAborted();
	const localUrl = `http://${LISTEN_HOST}:${opts.port}`;
	// With --tunnel, a tunnel failure aborts here: the server never starts with a local issuer.
	const tunnel = opts.tunnel ? await openTunnel(localUrl, signal) : undefined;
	const tunnelMode = opts.tunnel || opts.tunnelUrl !== undefined;
	const url = tunnel?.url ?? opts.tunnelUrl?.replace(/\/+$/, '') ?? opts.baseUrl?.replace(/\/+$/, '') ?? localUrl;
	// The default demo secret is public: anything reachable beyond loopback must not accept tokens anyone could mint.
	const ephemeralSecret = !opts.jwtSecret && (tunnelMode || !isLoopbackHost(host));
	const jwtSecret = opts.jwtSecret ?? (ephemeralSecret ? randomBytes(32).toString('hex') : undefined);

	let server: Server | undefined;
	try {
		checkAborted();
		const {
			app,
			pack: loaded,
			demoUsers,
		} = await createApp(pack as Parameters<typeof createApp>[0], {
			baseUrl: url,
			host,
			...(opts.locale && { locale: opts.locale }),
			...(opts.modules !== undefined && { modules: opts.modules }),
			...(opts.dealerSearchScope !== undefined && { dealerSearchScope: opts.dealerSearchScope }),
			...(jwtSecret && { jwtSecret }),
			jsonResponse: tunnelMode || undefined,
		});
		server = createAdaptorServer({ fetch: app.fetch }) as Server;
		await listen(server, opts.port, host);
		const reachable =
			!tunnelMode ||
			(await waitUntilReachable(url, deps.probe ?? publicHealthProbe, deps.readinessTimeoutMs ?? 30_000, signal));
		checkAborted();
		for (const line of renderBanner({ url, packName: loaded.config.name, tunnel: opts.tunnel, demoUsers })) log(line);
		if (ephemeralSecret) log(EPHEMERAL_SECRET_NOTICE);
		if (!reachable) warn(NOT_REACHABLE_YET_WARNING);
	} catch (error) {
		if (server?.listening) await closeServer(server);
		await tunnel?.close();
		if (error instanceof CliError) throw error;
		throw new CliError(`Could not start the server: ${error instanceof Error ? error.message : String(error)}`, {
			cause: error,
		});
	}

	const running = server;
	let closed: Promise<void> | undefined;
	const close = () => {
		closed ??= Promise.all([closeServer(running), tunnel?.close()]).then(() => undefined);
		return closed;
	};
	// Fail closed: once the tunnel is gone, the public issuer is wrong, so stop serving.
	const failed = new Promise<CliError>((resolve) => {
		tunnel?.exited?.then(async (exit) => {
			await close();
			resolve(
				new CliError(
					`The tunnel stopped (cloudflared ${describeExit(exit)}); the public URL ${url} is no longer valid. Run start --tunnel again.`,
				),
			);
		});
	});
	return { url, close, failed };
}
