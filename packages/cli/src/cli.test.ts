import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import { main } from './cli.js';
import { type StartOptions, start } from './commands/start.js';
import type { TunnelExit } from './tunnel.js';

async function freePort(): Promise<number> {
	const probe = createServer();
	await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
	const { port } = probe.address() as { port: number };
	await new Promise<void>((resolve) => probe.close(() => resolve()));
	return port;
}

function localProbe(tunnelUrl: string, port: number) {
	return async (url: string) => (await fetch(url.replace(tunnelUrl, `http://127.0.0.1:${port}`))).status;
}

import { CliError } from './errors.js';

function io(env: Record<string, string> = {}) {
	const out: string[] = [];
	const err: string[] = [];
	return {
		out,
		err,
		io: { stdout: (line: string) => out.push(line), stderr: (line: string) => err.push(line), env, cwd: process.cwd() },
	};
}

describe('main', () => {
	it.each(['--version', '-v'])('prints only the installed CLI version for %s', async (flag) => {
		const t = io();
		const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
		expect(await main([flag], t.io)).toBe(0);
		expect(t.out).toEqual([manifest.version]);
		expect(t.err).toEqual([]);
	});

	it('prints a CliError as one line without a stack trace and exits 1', async () => {
		const t = io();
		const code = await main(['start', '--port', 'nope'], {
			...t.io,
			startServer: async () => {
				throw new CliError('should not run');
			},
		});
		expect(code).toBe(1);
		expect(t.err).toHaveLength(1);
		expect(t.err[0]).toContain('--port must be a number between 1 and 65535');
		expect(t.err[0]).not.toContain('    at ');
	});

	it('passes --host and --base-url through to start', async () => {
		const t = io({ JWT_SECRET: 'test-secret' });
		let seen: StartOptions | undefined;
		const code = await main(
			['start', '--host', '0.0.0.0', '--base-url', 'https://demo.example.com', '--port', '3341'],
			{
				...t.io,
				startServer: async (opts) => {
					seen = opts;
					throw new CliError('stop here');
				},
			},
		);
		expect(code).toBe(1);
		expect(seen).toMatchObject({ host: '0.0.0.0', baseUrl: 'https://demo.example.com', port: 3341, tunnel: false });
	});

	it('falls back to OPENAUTO_HOST, BASE_URL, PORT and PACK from the environment; flags win', async () => {
		const seen: StartOptions[] = [];
		const startServer = async (opts: StartOptions): Promise<never> => {
			seen.push(opts);
			throw new CliError('stop here');
		};
		const env = {
			OPENAUTO_HOST: '0.0.0.0',
			BASE_URL: 'http://localhost:3200',
			PORT: '4000',
			PACK: './some-pack',
			JWT_SECRET: 's3',
		};
		await main(['start'], { ...io(env).io, startServer });
		await main(['start', '--port', '4001', '--host', '127.0.0.1'], { ...io(env).io, startServer });
		expect(seen[0]).toMatchObject({
			host: '0.0.0.0',
			baseUrl: 'http://localhost:3200',
			port: 4000,
			pack: './some-pack',
			jwtSecret: 's3',
		});
		expect(seen[1]).toMatchObject({ host: '127.0.0.1', port: 4001 });
	});

	it('reads OPEN_AUTO_LOCALE, OPEN_AUTO_MODULES and DEALER_SEARCH_SCOPE from the environment; --locale wins', async () => {
		const seen: StartOptions[] = [];
		const startServer = async (opts: StartOptions): Promise<never> => {
			seen.push(opts);
			throw new CliError('stop here');
		};
		const env = { OPEN_AUTO_LOCALE: 'es-MX', OPEN_AUTO_MODULES: 'inventory', DEALER_SEARCH_SCOPE: 'country:MX' };
		await main(['start'], { ...io(env).io, startServer });
		await main(['start', '--locale', 'pt-BR'], { ...io(env).io, startServer });
		await main(['start'], { ...io({ OPEN_AUTO_LOCALE: '' }).io, startServer });
		expect(seen[0]).toMatchObject({ locale: 'es-MX', modules: 'inventory', dealerSearchScope: 'country:MX' });
		expect(seen[1]).toMatchObject({ locale: 'pt-BR' });
		expect(seen[2]).not.toHaveProperty('locale');
		expect(seen[2]).not.toHaveProperty('modules');
		expect(seen[2]).not.toHaveProperty('dealerSearchScope');
	});

	it('rejects an unsupported OPEN_AUTO_LOCALE', async () => {
		const startServer = vi.fn(async (): Promise<never> => {
			throw new CliError('stop here');
		});
		const t = io({ OPEN_AUTO_LOCALE: 'xx-YY' });
		expect(await main(['start'], { ...t.io, startServer })).toBe(1);
		expect(t.err[0]).toContain('Unsupported locale "xx-YY"');
		expect(startServer).not.toHaveBeenCalled();
	});

	it('rejects --base-url together with --tunnel', async () => {
		const t = io();
		const code = await main(['start', '--tunnel', '--base-url', 'https://demo.example.com'], {
			...t.io,
			startServer: async () => {
				throw new Error('should not run');
			},
		});
		expect(code).toBe(1);
		expect(t.err[0]).toContain('--base-url cannot be combined with --tunnel');
	});

	it('passes --tunnel-url (or OPENAUTO_TUNNEL_URL) and ignores BASE_URL with it', async () => {
		const seen: StartOptions[] = [];
		const startServer = async (opts: StartOptions): Promise<never> => {
			seen.push(opts);
			throw new CliError('stop here');
		};
		const tunnelUrl = 'https://stable-words.trycloudflare.com';
		await main(['start', '--tunnel-url', tunnelUrl], {
			...io({ BASE_URL: 'https://other.example.com' }).io,
			startServer,
		});
		await main(['start'], { ...io({ OPENAUTO_TUNNEL_URL: tunnelUrl }).io, startServer });
		expect(seen.map((opts) => opts.tunnelUrl)).toEqual([tunnelUrl, tunnelUrl]);
		expect(seen[0]?.baseUrl).toBeUndefined();
	});

	it('rejects --tunnel-url together with --base-url or --tunnel', async () => {
		const startServer = vi.fn(async (): Promise<never> => {
			throw new Error('should not run');
		});
		const a = io();
		expect(
			await main(['start', '--tunnel-url', 'https://t.example.com', '--base-url', 'https://b.example.com'], {
				...a.io,
				startServer,
			}),
		).toBe(1);
		expect(a.err[0]).toContain('--base-url cannot be combined with --tunnel-url');
		const b = io();
		expect(await main(['start', '--tunnel', '--tunnel-url', 'https://t.example.com'], { ...b.io, startServer })).toBe(
			1,
		);
		expect(b.err[0]).toContain('--tunnel-url cannot be combined with --tunnel');
		expect(startServer).not.toHaveBeenCalled();
	});

	it('ignores the generic HOST variable', async () => {
		let seen: StartOptions | undefined;
		await main(['start'], {
			...io({ HOST: '0.0.0.0' }).io,
			startServer: async (opts) => {
				seen = opts;
				throw new CliError('stop here');
			},
		});
		expect(seen?.host).toBeUndefined();
	});

	it('requires JWT_SECRET for a non-loopback base URL', async () => {
		const startServer = vi.fn(async (): Promise<never> => {
			throw new CliError('stop here');
		});
		const t = io({ BASE_URL: 'https://demo.example.com' });
		expect(await main(['start'], { ...t.io, startServer })).toBe(1);
		expect(t.err[0]).toContain('JWT_SECRET is required when the base URL is not loopback (demo.example.com)');
		expect(startServer).not.toHaveBeenCalled();
		for (const baseUrl of ['http://localhost:3200', 'http://127.0.0.1:3200', 'http://[::1]:3200']) {
			const local = io({ BASE_URL: baseUrl });
			await main(['start'], { ...local.io, startServer });
			expect(local.err[0]).toContain('stop here');
		}
	});

	it('rejects --tunnel with a --host that is neither loopback nor a wildcard', async () => {
		const startServer = vi.fn(async (): Promise<never> => {
			throw new CliError('stop here');
		});
		const t = io();
		expect(await main(['start', '--tunnel', '--host', '192.168.1.20'], { ...t.io, startServer })).toBe(1);
		expect(t.err[0]).toContain('--tunnel cannot be combined with --host 192.168.1.20');
		expect(startServer).not.toHaveBeenCalled();
		for (const host of ['127.0.0.1', 'localhost', '0.0.0.0', '::']) {
			const ok = io();
			await main(['start', '--tunnel', '--host', host], { ...ok.io, startServer });
			expect(ok.err[0]).toContain('stop here');
		}
	});

	it('rejects an unsupported --locale and lists the supported languages', async () => {
		const startServer = vi.fn(async (): Promise<never> => {
			throw new CliError('stop here');
		});
		const t = io();
		expect(await main(['start', '--locale', 'xx-YY'], { ...t.io, startServer })).toBe(1);
		expect(t.err[0]).toContain('--locale: Unsupported locale "xx-YY". Supported languages: en, es, pt');
		expect(startServer).not.toHaveBeenCalled();
		const ok = io();
		await main(['start', '--locale', 'pt-BR'], { ...ok.io, startServer });
		expect(ok.err[0]).toContain('stop here');
	});

	it('rejects a --base-url that is not an absolute http(s) URL', async () => {
		for (const bad of ['demo.example.com', 'ftp://demo.example.com', '/relative']) {
			const t = io();
			const code = await main(['start', '--base-url', bad], t.io);
			expect(code).toBe(1);
			expect(t.err[0]).toContain('--base-url must be an absolute http(s) URL');
		}
	});

	it('prints the stack when DEBUG includes openauto', async () => {
		const t = io({ DEBUG: 'openauto' });
		const code = await main(['smoke'], t.io);
		expect(code).toBe(1);
		expect(t.err.join('\n')).toContain('    at ');
	});

	it('rejects unknown commands with usage help', async () => {
		const t = io();
		expect(await main(['launch'], t.io)).toBe(1);
		expect(t.err[0]).toContain('Unknown command "launch"');
	});

	it('pack validate exits 1 and lists the errors for a missing pack', async () => {
		const t = io();
		expect(await main(['pack', 'validate', '@openauto/does-not-exist'], t.io)).toBe(1);
		expect(t.out.join('\n')).toContain('✗');
	});

	it('pack validate exits 0 for the example pack', async () => {
		const t = io();
		expect(await main(['pack', 'validate', '@openautoforum/example-oem'], t.io)).toBe(0);
		expect(t.out.join('\n')).toContain('✓');
	});

	it('start --tunnel prints one red line, closes the server and exits 1 when the tunnel dies', async () => {
		const port = await freePort();
		const tunnelUrl = 'https://fake-cli-tunnel.trycloudflare.com';
		let die: (exit: TunnelExit) => void = () => {};
		const exited = new Promise<TunnelExit>((resolve) => {
			die = resolve;
		});
		const removed = vi.fn();
		const t = io();
		const code = main(['start', '--tunnel', '--port', String(port)], {
			...t.io,
			color: true,
			startServer: (opts, deps) =>
				start(opts, {
					...deps,
					openTunnel: async () => ({ url: tunnelUrl, close: async () => {}, exited }),
					probe: localProbe(tunnelUrl, port),
				}),
			onStop: () => removed,
		});
		await vi.waitFor(() => expect(t.out.join('\n')).toContain('Ctrl+C to stop'));
		die({ code: 1, signal: null });

		expect(await code).toBe(1);
		expect(t.err).toHaveLength(1);
		expect(t.err[0].startsWith('\x1b[31m✗ The tunnel stopped')).toBe(true);
		expect(t.err[0]).toContain('no longer valid');
		expect(removed).toHaveBeenCalledOnce();
		await expect(fetch(`http://127.0.0.1:${port}/health`)).rejects.toThrow();
	});

	it('a stop request during startup aborts it, exits 130 and removes the signal listeners', async () => {
		const port = await freePort();
		const removed = vi.fn();
		let stop: () => void = () => {};
		let tunnelSignal: AbortSignal | undefined;
		const t = io();
		const code = main(['start', '--tunnel', '--port', String(port)], {
			...t.io,
			startServer: (opts, deps) =>
				start(opts, {
					...deps,
					openTunnel: (_url, signal) => {
						tunnelSignal = signal;
						return new Promise((_resolve, reject) =>
							signal?.addEventListener('abort', () => reject(new CliError('Interrupted.', { exitCode: 130 }))),
						);
					},
				}),
			onStop: (handler) => {
				stop = handler;
				return removed;
			},
		});
		await vi.waitFor(() => expect(tunnelSignal).toBeDefined());
		stop();

		expect(await code).toBe(130);
		expect(tunnelSignal?.aborted).toBe(true);
		expect(removed).toHaveBeenCalledOnce();
		expect(t.err).toEqual(['✗ Interrupted.']);
	});

	it('a stop request while running closes the server and exits 0', async () => {
		const port = await freePort();
		const removed = vi.fn();
		let stop: () => void = () => {};
		const t = io();
		const code = main(['start', '--port', String(port)], {
			...t.io,
			onStop: (handler) => {
				stop = handler;
				return removed;
			},
		});
		await vi.waitFor(() => expect(t.out.join('\n')).toContain('Ctrl+C to stop'));
		stop();
		expect(await code).toBe(0);
		expect(removed).toHaveBeenCalledOnce();
		await expect(fetch(`http://127.0.0.1:${port}/health`)).rejects.toThrow();
	});

	it('mentions the trailing /mcp handling in the help text', async () => {
		const t = io();
		expect(await main(['--help'], t.io)).toBe(0);
		expect(t.out.join('\n')).toContain('trailing /mcp');
	});

	it('prints the not-reachable warning in yellow under the banner', async () => {
		const port = await freePort();
		let stop: () => void = () => {};
		const t = io();
		const code = main(['start', '--tunnel', '--port', String(port)], {
			...t.io,
			color: true,
			startServer: (opts, deps) =>
				start(opts, {
					...deps,
					openTunnel: async () => ({ url: 'https://fake-slow-dns.trycloudflare.com', close: async () => {} }),
					probe: async () => {
						throw new Error('ENOTFOUND');
					},
					readinessTimeoutMs: 300,
				}),
			onStop: (handler) => {
				stop = handler;
				return () => {};
			},
		});
		await vi.waitFor(() => expect(t.out.join('\n')).toContain('not reachable from this machine yet'));
		const warning = t.out.find((line) => line.includes('not reachable from this machine yet'));
		expect(warning?.startsWith('\x1b[33m')).toBe(true);
		expect(t.out.indexOf(warning as string)).toBeGreaterThan(
			t.out.findIndex((line) => line.includes('Ctrl+C to stop')),
		);
		expect(t.err).toEqual([]);
		stop();
		expect(await code).toBe(0);
	});
});
