import { execFile, spawn as nodeSpawn } from 'node:child_process';
import { constants, createWriteStream } from 'node:fs';
import { access, chmod, lstat, mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { promisify } from 'node:util';
import { CliError, errorMessage, interrupted } from './errors.js';

const RELEASE_BASE_URL = 'https://github.com/cloudflare/cloudflared/releases/latest/download/';
const ALLOWED_DOWNLOAD_HOSTS = new Set([
	'github.com',
	'objects.githubusercontent.com',
	'release-assets.githubusercontent.com',
]);
const MAX_REDIRECTS = 5;
const TUNNEL_URL_PATTERN = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/g;
const REGISTERED_PATTERN = /Registered tunnel connection/i;
const MANUAL_INSTALL =
	'install cloudflared manually (https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) and make sure it is on your PATH';

export const DEFAULT_CACHE_DIR = join(homedir(), '.cache', 'openauto', 'bin');

interface ChildLike {
	stdout: NodeJS.ReadableStream | null;
	stderr: NodeJS.ReadableStream | null;
	exitCode: number | null;
	kill(signal?: NodeJS.Signals): boolean;
	on(event: 'error', listener: (error: Error) => void): unknown;
	on(event: 'exit', listener: (code: number | null, signal: NodeJS.Signals | null) => void): unknown;
	once(event: 'exit', listener: (code: number | null, signal: NodeJS.Signals | null) => void): unknown;
}

export type SpawnLike = (
	command: string,
	args: readonly string[],
	options: { stdio: ['ignore', 'pipe', 'pipe'] },
) => ChildLike;

export interface BinaryOptions {
	/** Where a downloaded cloudflared is kept. Defaults to ~/.cache/openauto/bin. */
	cacheDir?: string;
	/** Skip the PATH lookup and use (or download) the cached binary. */
	forceDownload?: boolean;
	pathEnv?: string;
	platform?: NodeJS.Platform | string;
	arch?: string;
	fetch?: typeof fetch;
	isExecutable?: (file: string) => Promise<boolean>;
	downloadTimeoutMs?: number;
	/** Aborting cancels the download (removing its temp dir) or kills cloudflared while waiting for the URL. */
	signal?: AbortSignal;
}

export interface QuickTunnelOptions extends BinaryOptions {
	/** How long to wait for cloudflared to print the public URL. Defaults to 30s. */
	timeoutMs?: number;
	/** Use this cloudflared binary instead of looking it up. */
	binary?: string;
	spawn?: SpawnLike;
	/** After the URL appears, how long to wait for the first registered connection before resolving anyway. */
	registrationGraceMs?: number;
}

export interface TunnelExit {
	code: number | null;
	signal: NodeJS.Signals | null;
}

export interface QuickTunnel {
	url: string;
	close(): Promise<void>;
	/** Resolves if cloudflared exits on its own after the tunnel opened; never resolves after close(). */
	exited?: Promise<TunnelExit>;
}

/** Live cloudflared children, so a forced exit can SIGKILL them synchronously. */
const liveChildren = new Set<ChildLike>();

export function killTunnelsNow(): void {
	for (const child of liveChildren) if (child.exitCode === null) child.kill('SIGKILL');
}

export function describeExit({ code, signal }: TunnelExit): string {
	return signal ? `was killed by ${signal}` : `exited with code ${code}`;
}

export function cloudflaredAsset(platform: string, arch: string): { asset: string; archive: boolean } {
	const cpu = arch === 'arm64' ? 'arm64' : arch === 'x64' ? 'amd64' : undefined;
	if (platform === 'darwin' && cpu) return { asset: `cloudflared-darwin-${cpu}.tgz`, archive: true };
	if (platform === 'linux' && cpu) return { asset: `cloudflared-linux-${cpu}`, archive: false };
	if (platform === 'win32' && cpu === 'amd64') return { asset: 'cloudflared-windows-amd64.exe', archive: false };
	throw new CliError(`No cloudflared download for ${platform}/${arch}: ${MANUAL_INSTALL}.`);
}

function binaryName(platform: string): string {
	return platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
}

async function defaultIsExecutable(file: string): Promise<boolean> {
	try {
		await access(file, constants.X_OK);
		return true;
	} catch {
		return false;
	}
}

/** Fetches `url`, following redirects manually so every hop is HTTPS and on an allowed GitHub host. */
async function fetchRelease(url: string, fetchImpl: typeof fetch, signal: AbortSignal): Promise<Response> {
	let current = url;
	for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
		const parsed = new URL(current);
		if (parsed.protocol !== 'https:' || !ALLOWED_DOWNLOAD_HOSTS.has(parsed.hostname)) {
			throw new CliError(`Refusing to download cloudflared from ${parsed.origin}; ${MANUAL_INSTALL}.`);
		}
		const response = await fetchImpl(current, { redirect: 'manual', signal });
		if (response.status >= 300 && response.status < 400) {
			await response.body?.cancel();
			const location = response.headers.get('location');
			if (!location) {
				throw new CliError(
					`Downloading cloudflared failed (HTTP ${response.status} redirect without a Location header); ${MANUAL_INSTALL}.`,
				);
			}
			current = new URL(location, current).href;
			continue;
		}
		if (!response.ok || !response.body) {
			await response.body?.cancel();
			throw new CliError(`Downloading cloudflared failed (HTTP ${response.status}); ${MANUAL_INSTALL}.`);
		}
		return response;
	}
	throw new CliError(`Downloading cloudflared failed (too many redirects); ${MANUAL_INSTALL}.`);
}

/** Downloads the official cloudflared release for this platform into `cacheDir` and returns its path. */
export async function downloadCloudflared(options: BinaryOptions = {}): Promise<string> {
	const platform = options.platform ?? process.platform;
	const arch = options.arch ?? process.arch;
	const cacheDir = options.cacheDir ?? DEFAULT_CACHE_DIR;
	const { asset, archive } = cloudflaredAsset(platform, arch);
	const name = binaryName(platform);
	const target = join(cacheDir, name);
	const signals = [AbortSignal.timeout(options.downloadTimeoutMs ?? 120_000)];
	if (options.signal) signals.push(options.signal);
	const signal = AbortSignal.any(signals);

	if (options.signal?.aborted) throw interrupted();
	await mkdir(cacheDir, { recursive: true });
	const workDir = await mkdtemp(join(cacheDir, '.download-'));
	try {
		const response = await fetchRelease(`${RELEASE_BASE_URL}${asset}`, options.fetch ?? fetch, signal);
		const downloaded = join(workDir, asset);
		await pipeline(Readable.fromWeb(response.body as WebReadableStream), createWriteStream(downloaded), { signal });
		let binary = downloaded;
		if (archive) {
			const extractDir = join(workDir, 'extract');
			await mkdir(extractDir);
			// Extract only the cloudflared member; anything else in the archive is ignored.
			await promisify(execFile)('tar', ['-xzf', downloaded, '-C', extractDir, name], { signal });
			binary = join(extractDir, name);
			if (!(await lstat(binary)).isFile())
				throw new CliError(`The cloudflared archive is malformed; ${MANUAL_INSTALL}.`);
		}
		signal.throwIfAborted();
		await chmod(binary, 0o755);
		await rename(binary, target);
		return target;
	} catch (error) {
		if (options.signal?.aborted) throw interrupted();
		if (error instanceof CliError) throw error;
		throw new CliError(`Downloading cloudflared failed (${errorMessage(error)}); ${MANUAL_INSTALL}.`, { cause: error });
	} finally {
		await rm(workDir, { recursive: true, force: true });
	}
}

/** cloudflared on PATH, else the cached download, else a fresh download. */
export async function resolveCloudflared(options: BinaryOptions = {}): Promise<string> {
	const platform = options.platform ?? process.platform;
	const isExecutable = options.isExecutable ?? defaultIsExecutable;
	const name = binaryName(platform);
	if (!options.forceDownload) {
		for (const dir of (options.pathEnv ?? process.env.PATH ?? '').split(delimiter)) {
			if (dir && (await isExecutable(join(dir, name)))) return join(dir, name);
		}
	}
	const cached = join(options.cacheDir ?? DEFAULT_CACHE_DIR, name);
	if (await isExecutable(cached)) return cached;
	return downloadCloudflared(options);
}

function terminate(child: ChildLike): Promise<void> {
	if (child.exitCode !== null) return Promise.resolve();
	return new Promise((resolve) => {
		const force = setTimeout(() => {
			child.kill('SIGKILL');
			resolve();
		}, 3000);
		force.unref?.();
		child.once('exit', () => {
			clearTimeout(force);
			resolve();
		});
		if (!child.kill('SIGTERM')) {
			clearTimeout(force);
			resolve();
		}
	});
}

/** Opens a Cloudflare Quick Tunnel to `localUrl`, installing cloudflared on first use. */
export async function openQuickTunnel(localUrl: string, opts: QuickTunnelOptions = {}): Promise<QuickTunnel> {
	const timeoutMs = opts.timeoutMs ?? 30_000;
	const { signal } = opts;
	if (signal?.aborted) throw interrupted();
	const binary = opts.binary ?? (await resolveCloudflared(opts));
	if (signal?.aborted) throw interrupted();
	const spawn = opts.spawn ?? (nodeSpawn as unknown as SpawnLike);

	let child: ChildLike;
	try {
		child = spawn(binary, ['tunnel', '--url', localUrl, '--no-autoupdate'], { stdio: ['ignore', 'pipe', 'pipe'] });
	} catch (error) {
		throw new CliError(`Could not start cloudflared (${errorMessage(error)}).`, { cause: error });
	}
	liveChildren.add(child);
	let closing = false;
	let reportExit: (exit: TunnelExit) => void = () => {};
	const exited = new Promise<TunnelExit>((resolve) => {
		reportExit = resolve;
	});
	const killOnExit = () => child.exitCode === null && child.kill('SIGKILL');
	process.once('exit', killOnExit);
	const close = async () => {
		closing = true;
		process.off('exit', killOnExit);
		await terminate(child);
		liveChildren.delete(child);
	};

	const url = await new Promise<string>((resolve, reject) => {
		let found: string | undefined;
		let output = '';
		let grace: NodeJS.Timeout | undefined;
		let settled = false;
		const onAbort = () => settle(interrupted());
		const settle = (error?: CliError) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			clearTimeout(grace);
			signal?.removeEventListener('abort', onAbort);
			if (error) {
				close().then(() => reject(error), reject);
			} else {
				resolve(found as string);
			}
		};
		const timer = setTimeout(
			() =>
				found
					? settle()
					: settle(
							new CliError(
								`cloudflared did not report a public URL within ${Math.round(timeoutMs / 1000)}s; check your internet connection and try again.`,
							),
						),
			timeoutMs,
		);
		signal?.addEventListener('abort', onAbort, { once: true });
		const onData = (chunk: Buffer | string) => {
			const text = String(chunk);
			output = `${output}${text}`.slice(-4000);
			if (!found) {
				found = [...output.matchAll(TUNNEL_URL_PATTERN)].map((m) => m[0]).find((u) => !u.startsWith('https://api.'));
				if (found) grace = setTimeout(() => settle(), opts.registrationGraceMs ?? 15_000);
			}
			if (found && REGISTERED_PATTERN.test(output)) settle();
		};
		child.stdout?.on('data', onData);
		child.stderr?.on('data', onData);
		child.on('error', (error) =>
			settle(new CliError(`Could not start cloudflared (${error.message}).`, { cause: error })),
		);
		child.on('exit', (code, exitSignal) => {
			liveChildren.delete(child);
			if (settled) {
				if (!closing) reportExit({ code, signal: exitSignal });
				return;
			}
			const lastLine = output.trim().split('\n').at(-1)?.trim();
			settle(
				new CliError(
					`cloudflared ${describeExit({ code, signal: exitSignal })} before opening the tunnel${lastLine ? `: ${lastLine}` : ''}`,
				),
			);
		});
	});

	return { url, close, exited };
}
