import { createServer, type Server } from 'node:net';
import { networkInterfaces } from 'node:os';
import { createApp } from '@openautoforum/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CliError } from '../errors.js';
import type { TunnelExit } from '../tunnel.js';
import { EPHEMERAL_SECRET_NOTICE, NOT_REACHABLE_YET_WARNING, start } from './start.js';

const PACK = '@openautoforum/example-oem';
const DEMO_SECRET = 'mock-jwt-secret-for-demo-only';
const quiet = () => {};

async function freePort(): Promise<number> {
	const server = createServer();
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const { port } = server.address() as { port: number };
	await new Promise<void>((resolve) => server.close(() => resolve()));
	return port;
}

async function isListening(port: number): Promise<boolean> {
	try {
		await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1000) });
		return true;
	} catch {
		return false;
	}
}

/** Stands in for the public internet: requests to the fake tunnel URL go to the local server. */
function tunnelProbe(tunnelUrl: string, port: number) {
	return async (url: string) => (await fetch(url.replace(tunnelUrl, `http://127.0.0.1:${port}`))).status;
}

function fakeTunnel(url: string) {
	let die: (exit: TunnelExit) => void = () => {};
	const exited = new Promise<TunnelExit>((resolve) => {
		die = resolve;
	});
	const close = vi.fn().mockResolvedValue(undefined);
	return { tunnel: { url, close, exited }, close, die };
}

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
	while (cleanups.length > 0) await cleanups.pop()?.();
});

describe('start', () => {
	it('binds the requested host and uses an explicit baseUrl without a tunnel', async () => {
		const port = await freePort();
		const createAppSpy = vi.fn(createApp);
		const running = await start(
			{ pack: PACK, port, tunnel: false, host: '0.0.0.0', baseUrl: 'http://localhost:3200/' },
			{ log: quiet, createApp: createAppSpy },
		);
		cleanups.push(running.close);
		expect(running.url).toBe('http://localhost:3200');
		expect(createAppSpy.mock.calls[0]?.[1]).toMatchObject({ baseUrl: 'http://localhost:3200', host: '0.0.0.0' });
		expect(await isListening(port)).toBe(true);
		// 0.0.0.0 also answers on a non-loopback interface (skipped where the machine has none).
		const lan = Object.values(networkInterfaces())
			.flat()
			.find((nic) => nic && nic.family === 'IPv4' && !nic.internal);
		if (lan) expect((await fetch(`http://${lan.address}:${port}/health`)).status).toBe(200);
	});

	it('passes the deployment runtime settings to the server', async () => {
		const port = await freePort();
		const createAppSpy = vi.fn(createApp);
		const running = await start(
			{ pack: PACK, port, tunnel: false, locale: 'es-MX', dealerSearchScope: '25' },
			{ log: quiet, createApp: createAppSpy },
		);
		cleanups.push(running.close);
		expect(createAppSpy.mock.calls[0]?.[1]).toMatchObject({ locale: 'es-MX', dealerSearchScope: '25' });
		expect(createAppSpy.mock.calls[0]?.[1]).not.toHaveProperty('modules');
	});

	it('start fails with a one-line error when the port is in use', async () => {
		const port = await freePort();
		const blocker: Server = createServer();
		await new Promise<void>((resolve) => blocker.listen(port, '127.0.0.1', resolve));
		cleanups.push(() => new Promise((resolve) => blocker.close(() => resolve())));
		const openTunnel = vi.fn();

		const error = await start({ pack: PACK, port, tunnel: true }, { openTunnel, log: quiet }).catch((e) => e);

		expect(error).toBeInstanceOf(CliError);
		expect(error.message).toBe(`Port ${port} is already in use. Stop the other process or pass --port <number>.`);
		expect(error.message).not.toContain('\n');
		expect(openTunnel).not.toHaveBeenCalled();
	});

	it('start --tunnel exits non-zero and never serves when the tunnel rejects', async () => {
		const port = await freePort();
		const openTunnel = vi.fn().mockRejectedValue(new CliError('Could not open the tunnel: offline'));
		const log = vi.fn();
		const createAppSpy = vi.fn(createApp);

		const error = await start({ pack: PACK, port, tunnel: true }, { openTunnel, log, createApp: createAppSpy }).catch(
			(e) => e,
		);

		expect(error).toBeInstanceOf(CliError);
		expect(error.exitCode).toBe(1);
		expect(error.message).toContain('Could not open the tunnel');
		expect(openTunnel).toHaveBeenCalledWith(`http://127.0.0.1:${port}`, undefined);
		expect(createAppSpy).not.toHaveBeenCalled();
		expect(await isListening(port)).toBe(false);
		expect(log.mock.calls.flat().join('\n')).not.toMatch(/localhost|127\.0\.0\.1/);
	});

	it('start --tunnel passes the tunnel URL as baseUrl and jsonResponse true', async () => {
		const port = await freePort();
		const tunnelUrl = 'https://fake-tunnel-words.trycloudflare.com';
		const fake = fakeTunnel(tunnelUrl);
		const openTunnel = vi.fn().mockResolvedValue(fake.tunnel);
		const lines: string[] = [];

		const running = await start(
			{ pack: PACK, port, tunnel: true },
			{ openTunnel, log: (l) => lines.push(l), probe: tunnelProbe(tunnelUrl, port) },
		);
		cleanups.push(() => running.close());

		expect(running.url).toBe(tunnelUrl);
		const discovery = await (await fetch(`http://127.0.0.1:${port}/.well-known/oauth-authorization-server`)).json();
		expect(discovery.issuer).toBe(tunnelUrl);
		const init = await fetch(`http://127.0.0.1:${port}/mcp`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
			body: JSON.stringify({
				jsonrpc: '2.0',
				id: 1,
				method: 'initialize',
				params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } },
			}),
		});
		expect(init.headers.get('content-type')).toContain('application/json');

		const banner = lines.join('\n');
		expect(banner).toContain(`${tunnelUrl}/mcp`);
		expect(banner).toContain('URL changes on every start');
		expect(banner).toContain('Ctrl+C to stop');
		expect(banner).not.toMatch(/localhost|127\.0\.0\.1/);

		await running.close();
		cleanups.pop();
		expect(fake.close).toHaveBeenCalledOnce();
		expect(await isListening(port)).toBe(false);
	});

	it('start with tunnelUrl serves like --tunnel without opening a tunnel', async () => {
		const port = await freePort();
		const tunnelUrl = 'https://stable-words.trycloudflare.com';
		const openTunnel = vi.fn();
		const lines: string[] = [];

		const running = await start(
			{ pack: PACK, port, tunnel: false, tunnelUrl: `${tunnelUrl}/` },
			{ openTunnel, log: (l) => lines.push(l), probe: tunnelProbe(tunnelUrl, port) },
		);
		cleanups.push(() => running.close());

		expect(openTunnel).not.toHaveBeenCalled();
		expect(running.url).toBe(tunnelUrl);
		const discovery = await (await fetch(`http://127.0.0.1:${port}/.well-known/oauth-authorization-server`)).json();
		expect(discovery.issuer).toBe(tunnelUrl);
		const init = await fetch(`http://127.0.0.1:${port}/mcp`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
			body: JSON.stringify({
				jsonrpc: '2.0',
				id: 1,
				method: 'initialize',
				params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } },
			}),
		});
		expect(init.headers.get('content-type')).toContain('application/json');
		const banner = lines.join('\n');
		expect(banner).toContain(`${tunnelUrl}/mcp`);
		expect(banner).not.toContain('URL changes on every start');
		expect(banner).toContain(EPHEMERAL_SECRET_NOTICE);
	});

	it('binds to 127.0.0.1 only and points the tunnel there', async () => {
		const port = await freePort();
		const tunnelUrl = 'https://fake-loopback.trycloudflare.com';
		const openTunnel = vi.fn().mockResolvedValue(fakeTunnel(tunnelUrl).tunnel);
		const running = await start(
			{ pack: PACK, port, tunnel: true },
			{ openTunnel, log: quiet, probe: tunnelProbe(tunnelUrl, port) },
		);
		cleanups.push(() => running.close());

		expect(openTunnel).toHaveBeenCalledWith(`http://127.0.0.1:${port}`, undefined);
		// Another process can still take the same port on a non-loopback wildcard address only if we did not bind it.
		const probe = createServer();
		const result = await new Promise<string>((resolve) => {
			probe.once('error', (error: NodeJS.ErrnoException) => resolve(error.code ?? 'error'));
			probe.listen(port, '127.0.0.1', () => probe.close(() => resolve('free')));
		});
		expect(result).toBe('EADDRINUSE');
		const ipv6 = await fetch(`http://[::1]:${port}/health`, { signal: AbortSignal.timeout(1000) }).then(
			() => 'reachable',
			() => 'unreachable',
		);
		expect(ipv6).toBe('unreachable');
	});

	it('uses a random per-run JWT secret with --tunnel unless one is given', async () => {
		const runtimes: { jwtSecret?: string }[] = [];
		const createAppSpy = vi.fn(
			async (pack: Parameters<typeof createApp>[0], runtime: Parameters<typeof createApp>[1]) => {
				runtimes.push(runtime);
				return createApp(pack, runtime);
			},
		) as unknown as typeof createApp;

		const logs: string[][] = [];
		for (const jwtSecret of [undefined, undefined, 'from-env-secret']) {
			const port = await freePort();
			const tunnelUrl = `https://fake-secret-${runtimes.length}.trycloudflare.com`;
			const lines: string[] = [];
			logs.push(lines);
			const running = await start(
				{ pack: PACK, port, tunnel: true, ...(jwtSecret && { jwtSecret }) },
				{
					openTunnel: async () => fakeTunnel(tunnelUrl).tunnel,
					createApp: createAppSpy,
					log: (line) => lines.push(line),
					probe: tunnelProbe(tunnelUrl, port),
				},
			);
			await running.close();
		}
		expect(logs[0]).toContain(EPHEMERAL_SECRET_NOTICE);
		expect(logs[2]).not.toContain(EPHEMERAL_SECRET_NOTICE);

		const [first, second, given] = runtimes.map((runtime) => runtime.jwtSecret);
		expect(first).toMatch(/^[0-9a-f]{64}$/);
		expect(second).toMatch(/^[0-9a-f]{64}$/);
		expect(first).not.toBe(second);
		expect(first).not.toBe(DEMO_SECRET);
		expect(given).toBe('from-env-secret');

		const port = await freePort();
		const local = await start({ pack: PACK, port, tunnel: false }, { createApp: createAppSpy, log: quiet });
		await local.close();
		expect(runtimes.at(-1)?.jwtSecret).toBeUndefined();
	});

	it('uses a random per-run JWT secret when bound beyond loopback without one', async () => {
		const runtimes: { jwtSecret?: string }[] = [];
		const createAppSpy = vi.fn(
			async (pack: Parameters<typeof createApp>[0], runtime: Parameters<typeof createApp>[1]) => {
				runtimes.push(runtime);
				return createApp(pack, runtime);
			},
		) as unknown as typeof createApp;
		const lines: string[] = [];
		const running = await start(
			{ pack: PACK, port: await freePort(), tunnel: false, host: '0.0.0.0' },
			{ createApp: createAppSpy, log: (line) => lines.push(line) },
		);
		await running.close();
		expect(runtimes[0]?.jwtSecret).toMatch(/^[0-9a-f]{64}$/);
		expect(lines).toContain(EPHEMERAL_SECRET_NOTICE);

		const given = await start(
			{ pack: PACK, port: await freePort(), tunnel: false, host: '0.0.0.0', jwtSecret: 'from-env-secret' },
			{ createApp: createAppSpy, log: quiet },
		);
		await given.close();
		expect(runtimes[1]?.jwtSecret).toBe('from-env-secret');
	});

	it('prints the banner with a warning, and keeps serving, when the readiness probe times out', async () => {
		const port = await freePort();
		const fake = fakeTunnel('https://fake-unreachable.trycloudflare.com');
		const lines: string[] = [];
		const warnings: string[] = [];
		const unreachable = vi.fn(async (_url: string, _timeoutMs: number): Promise<number> => {
			throw new Error('getaddrinfo ENOTFOUND');
		});

		const running = await start(
			{ pack: PACK, port, tunnel: true },
			{
				openTunnel: async () => fake.tunnel,
				log: (line) => lines.push(line),
				warn: (line) => warnings.push(line),
				probe: unreachable,
				readinessTimeoutMs: 600,
			},
		);
		cleanups.push(() => running.close());

		expect(unreachable.mock.calls.length).toBeGreaterThan(1);
		expect(String(unreachable.mock.calls[0][0])).toBe('https://fake-unreachable.trycloudflare.com/health');
		expect(lines.join('\n')).toContain('https://fake-unreachable.trycloudflare.com/mcp');
		expect(lines.join('\n')).toContain('Ctrl+C to stop');
		expect(warnings).toEqual([NOT_REACHABLE_YET_WARNING]);
		expect(fake.close).not.toHaveBeenCalled();
		expect(await isListening(port)).toBe(true);
	});

	it('prints no warning when the readiness probe succeeds', async () => {
		const port = await freePort();
		const tunnelUrl = 'https://fake-reachable.trycloudflare.com';
		const warnings: string[] = [];
		const running = await start(
			{ pack: PACK, port, tunnel: true },
			{
				openTunnel: async () => fakeTunnel(tunnelUrl).tunnel,
				log: quiet,
				warn: (line) => warnings.push(line),
				probe: tunnelProbe(tunnelUrl, port),
			},
		);
		cleanups.push(() => running.close());
		expect(warnings).toEqual([]);
	});

	it('closes the server and reports a failure when the tunnel dies while running', async () => {
		const port = await freePort();
		const tunnelUrl = 'https://fake-dying-tunnel.trycloudflare.com';
		const fake = fakeTunnel(tunnelUrl);

		const running = await start(
			{ pack: PACK, port, tunnel: true },
			{ openTunnel: async () => fake.tunnel, log: quiet, probe: tunnelProbe(tunnelUrl, port) },
		);
		cleanups.push(() => running.close());
		expect(await isListening(port)).toBe(true);

		fake.die({ code: null, signal: 'SIGKILL' });
		const failure = await running.failed;

		expect(failure).toBeInstanceOf(CliError);
		expect(failure.exitCode).toBe(1);
		expect(failure.message).toContain('The tunnel stopped (cloudflared was killed by SIGKILL)');
		expect(failure.message).toContain('no longer valid');
		expect(await isListening(port)).toBe(false);
	});

	it('an abort during the tunnel wait rejects with exit code 130 and never serves', async () => {
		const port = await freePort();
		const controller = new AbortController();
		const openTunnel = vi.fn(
			(_url: string, signal?: AbortSignal) =>
				new Promise<never>((_resolve, reject) => {
					signal?.addEventListener('abort', () => reject(new CliError('Interrupted.', { exitCode: 130 })));
				}),
		);

		const pending = start({ pack: PACK, port, tunnel: true }, { openTunnel, log: quiet, signal: controller.signal });
		await vi.waitFor(() => expect(openTunnel).toHaveBeenCalled());
		controller.abort();
		const error = await pending.catch((e) => e);

		expect(error).toBeInstanceOf(CliError);
		expect(error.exitCode).toBe(130);
		expect(await isListening(port)).toBe(false);
	});
});
