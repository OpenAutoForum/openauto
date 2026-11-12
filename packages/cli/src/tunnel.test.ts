import { EventEmitter } from 'node:events';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CliError } from './errors.js';
import { cloudflaredAsset, downloadCloudflared, openQuickTunnel, resolveCloudflared } from './tunnel.js';

class FakeChild extends EventEmitter {
	stdout = new PassThrough();
	stderr = new PassThrough();
	killed = false;
	exitCode: number | null = null;
	kill = vi.fn(() => {
		this.killed = true;
		queueMicrotask(() => {
			this.exitCode = 0;
			this.emit('exit', 0, 'SIGTERM');
		});
		return true;
	});
}

function fakeSpawn(onSpawn?: (child: FakeChild) => void) {
	const children: FakeChild[] = [];
	const spawn = vi.fn((_command: string, _args: readonly string[]) => {
		const child = new FakeChild();
		children.push(child);
		queueMicrotask(() => onSpawn?.(child));
		return child;
	});
	return { spawn, children };
}

describe('openQuickTunnel', () => {
	it('parses the quick tunnel URL, ignoring the API host, and close() kills the child', async () => {
		const { spawn, children } = fakeSpawn((child) => {
			child.stderr.write('INF Requesting new quick Tunnel on https://api.trycloudflare.com...\n');
			child.stderr.write('INF |  https://brave-lemon-quartz.trycloudflare.com  |\n');
			child.stderr.write('INF Registered tunnel connection connIndex=0\n');
		});

		const tunnel = await openQuickTunnel('http://localhost:3310', { binary: '/bin/cloudflared', spawn });

		expect(tunnel.url).toBe('https://brave-lemon-quartz.trycloudflare.com');
		expect(spawn).toHaveBeenCalledWith(
			'/bin/cloudflared',
			['tunnel', '--url', 'http://localhost:3310', '--no-autoupdate'],
			expect.anything(),
		);
		await tunnel.close();
		expect(children[0].kill).toHaveBeenCalled();
	});

	it('resolves exited when cloudflared dies after the tunnel opened', async () => {
		const { spawn, children } = fakeSpawn((child) => {
			child.stderr.write('INF |  https://brave-lemon-quartz.trycloudflare.com  |\nINF Registered tunnel connection\n');
		});
		const tunnel = await openQuickTunnel('http://localhost:3310', { binary: '/bin/cloudflared', spawn });
		children[0].exitCode = 1;
		children[0].emit('exit', 1, null);
		expect(await tunnel.exited).toEqual({ code: 1, signal: null });
	});

	it('rejects with CliError on timeout and kills the child', async () => {
		const { spawn, children } = fakeSpawn();
		const error = await openQuickTunnel('http://localhost:3310', {
			binary: '/bin/cloudflared',
			spawn,
			timeoutMs: 50,
		}).catch((e) => e);
		expect(error).toBeInstanceOf(CliError);
		expect(error.message).toContain('did not report a public URL within');
		expect(children[0].kill).toHaveBeenCalled();
	});

	it('an abort during the tunnel wait kills the child and rejects with exit code 130', async () => {
		const { spawn, children } = fakeSpawn();
		const controller = new AbortController();
		const pending = openQuickTunnel('http://127.0.0.1:3310', {
			binary: '/bin/cloudflared',
			spawn,
			signal: controller.signal,
		}).catch((e) => e);
		await vi.waitFor(() => expect(children).toHaveLength(1));
		controller.abort();
		const error = await pending;
		expect(error).toBeInstanceOf(CliError);
		expect(error.exitCode).toBe(130);
		expect(children[0].kill).toHaveBeenCalled();
	});

	it('reports the signal when cloudflared is killed before opening the tunnel', async () => {
		const { spawn } = fakeSpawn((child) => child.emit('exit', null, 'SIGKILL'));
		const error = await openQuickTunnel('http://127.0.0.1:3310', { binary: '/bin/cloudflared', spawn }).catch((e) => e);
		expect(error.message).toContain('cloudflared was killed by SIGKILL');
	});

	it('rejects with CliError when cloudflared cannot be spawned', async () => {
		const { spawn } = fakeSpawn((child) =>
			child.emit('error', Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' })),
		);
		const error = await openQuickTunnel('http://localhost:3310', { binary: '/missing/cloudflared', spawn }).catch(
			(e) => e,
		);
		expect(error).toBeInstanceOf(CliError);
		expect(error.message).toContain('Could not start cloudflared');
	});

	it('rejects with CliError when cloudflared exits before printing a URL', async () => {
		const { spawn } = fakeSpawn((child) => {
			child.stderr.write('ERR failed to request quick Tunnel: no network\n');
			child.exitCode = 1;
			child.emit('exit', 1, null);
		});
		const error = await openQuickTunnel('http://localhost:3310', { binary: '/bin/cloudflared', spawn }).catch((e) => e);
		expect(error).toBeInstanceOf(CliError);
		expect(error.message).toContain('exited');
		expect(error.message).toContain('no network');
	});
});

describe('cloudflared binary', () => {
	it('maps platforms to release assets and rejects unsupported ones', () => {
		expect(cloudflaredAsset('darwin', 'arm64')).toEqual({ asset: 'cloudflared-darwin-arm64.tgz', archive: true });
		expect(cloudflaredAsset('darwin', 'x64')).toEqual({ asset: 'cloudflared-darwin-amd64.tgz', archive: true });
		expect(cloudflaredAsset('linux', 'arm64')).toEqual({ asset: 'cloudflared-linux-arm64', archive: false });
		expect(cloudflaredAsset('linux', 'x64')).toEqual({ asset: 'cloudflared-linux-amd64', archive: false });
		expect(cloudflaredAsset('win32', 'x64')).toEqual({ asset: 'cloudflared-windows-amd64.exe', archive: false });
		expect(() => cloudflaredAsset('freebsd', 'x64')).toThrow(CliError);
		expect(() => cloudflaredAsset('linux', 'ia32')).toThrow('install cloudflared manually');
	});

	let cacheDir: string;
	beforeEach(async () => {
		cacheDir = await mkdtemp(join(tmpdir(), 'openauto-cf-'));
	});
	afterEach(() => rm(cacheDir, { recursive: true, force: true }));

	it('downloads over allowed HTTPS redirects into the cache and makes it executable', async () => {
		const fetchImpl = vi.fn(async (url: string | URL) => {
			const href = String(url);
			if (href.startsWith('https://github.com/')) {
				return new Response(null, {
					status: 302,
					headers: { location: 'https://release-assets.githubusercontent.com/asset?sig=x' },
				});
			}
			return new Response('fake-binary');
		});

		const path = await downloadCloudflared({
			cacheDir,
			platform: 'linux',
			arch: 'x64',
			fetch: fetchImpl as typeof fetch,
		});

		expect(path).toBe(join(cacheDir, 'cloudflared'));
		expect(String(fetchImpl.mock.calls[0][0])).toBe(
			'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64',
		);
		expect(await readFile(path, 'utf8')).toBe('fake-binary');
		expect((await stat(path)).mode & 0o777).toBe(0o755);
	});

	it('refuses redirects to other hosts or to plain HTTP', async () => {
		for (const location of ['https://evil.example.org/cloudflared', 'http://objects.githubusercontent.com/x']) {
			const fetchImpl = vi.fn(async () => new Response(null, { status: 302, headers: { location } }));
			const error = await downloadCloudflared({
				cacheDir,
				platform: 'linux',
				arch: 'x64',
				fetch: fetchImpl as unknown as typeof fetch,
			}).catch((e) => e);
			expect(error).toBeInstanceOf(CliError);
			expect(error.message).toContain('install cloudflared manually');
		}
	});

	it('an abort during the download removes the temp dir and rejects with exit code 130', async () => {
		const controller = new AbortController();
		let started: () => void = () => {};
		const streaming = new Promise<void>((resolve) => {
			started = resolve;
		});
		const fetchImpl = vi.fn(async () => {
			const body = new ReadableStream({
				start(stream) {
					stream.enqueue(new TextEncoder().encode('partial'));
					started();
				},
			});
			return new Response(body);
		});
		const pending = downloadCloudflared({
			cacheDir,
			platform: 'linux',
			arch: 'x64',
			fetch: fetchImpl as unknown as typeof fetch,
			signal: controller.signal,
		}).catch((e) => e);
		await streaming;
		await vi.waitFor(async () => expect((await readdir(cacheDir)).some((f) => f.startsWith('.download-'))).toBe(true));
		controller.abort();
		const error = await pending;
		expect(error).toBeInstanceOf(CliError);
		expect(error.exitCode).toBe(130);
		expect(await readdir(cacheDir)).toEqual([]);
	});

	it('rejects a redirect without a Location header with a clear message', async () => {
		const cancel = vi.fn();
		const fetchImpl = vi.fn(async () => {
			const response = new Response(new ReadableStream({ cancel }), { status: 302 });
			return response;
		});
		const error = await downloadCloudflared({
			cacheDir,
			platform: 'linux',
			arch: 'x64',
			fetch: fetchImpl as unknown as typeof fetch,
		}).catch((e) => e);
		expect(error).toBeInstanceOf(CliError);
		expect(error.message).toContain('redirect without a Location header');
		expect(cancel).toHaveBeenCalled();
	});

	it('extracts only cloudflared from the darwin archive and requires a regular file', async () => {
		const scratch = await mkdtemp(join(tmpdir(), 'openauto-tgz-'));
		try {
			await writeFile(join(scratch, 'cloudflared'), 'fake-binary');
			await writeFile(join(scratch, 'extra.txt'), 'should not be extracted');
			await promisify(execFile)('tar', ['-czf', join(scratch, 'a.tgz'), '-C', scratch, 'cloudflared', 'extra.txt']);
			const archive = await readFile(join(scratch, 'a.tgz'));
			const fetchImpl = vi.fn(async () => new Response(archive));
			const path = await downloadCloudflared({
				cacheDir,
				platform: 'darwin',
				arch: 'arm64',
				fetch: fetchImpl as unknown as typeof fetch,
			});
			expect(await readFile(path, 'utf8')).toBe('fake-binary');
			expect(await readdir(cacheDir)).toEqual(['cloudflared']);

			await rm(join(scratch, 'cloudflared'));
			await mkdir(join(scratch, 'cloudflared'));
			await promisify(execFile)('tar', ['-czf', join(scratch, 'b.tgz'), '-C', scratch, 'cloudflared']);
			const dirArchive = await readFile(join(scratch, 'b.tgz'));
			const otherCache = join(scratch, 'cache');
			const error = await downloadCloudflared({
				cacheDir: otherCache,
				platform: 'darwin',
				arch: 'arm64',
				fetch: (async () => new Response(dirArchive)) as unknown as typeof fetch,
			}).catch((e) => e);
			expect(error).toBeInstanceOf(CliError);
			expect(await readdir(otherCache)).toEqual([]);
		} finally {
			await rm(scratch, { recursive: true, force: true });
		}
	});

	it('prefers cloudflared on PATH unless a download is forced', async () => {
		const fetchImpl = vi.fn(async () => new Response('fake-binary'));
		const onPath = await resolveCloudflared({
			cacheDir,
			pathEnv: '/bin',
			platform: 'linux',
			arch: 'x64',
			fetch: fetchImpl as unknown as typeof fetch,
			isExecutable: async (file) => file === '/bin/cloudflared',
		});
		expect(onPath).toBe('/bin/cloudflared');
		expect(fetchImpl).not.toHaveBeenCalled();

		const forced = await resolveCloudflared({
			cacheDir,
			pathEnv: '/bin',
			forceDownload: true,
			platform: 'linux',
			arch: 'x64',
			fetch: fetchImpl as unknown as typeof fetch,
		});
		expect(forced).toBe(join(cacheDir, 'cloudflared'));
		expect(fetchImpl).toHaveBeenCalledOnce();
	});
});
