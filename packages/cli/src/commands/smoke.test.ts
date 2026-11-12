import { createServer } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { start } from './start.js';
import { sameUrl } from '../lib/checks.js';
import { smoke } from './smoke.js';

let running: { url: string; close(): Promise<void> };

beforeAll(async () => {
	const probe = createServer();
	await new Promise<void>((resolve) => probe.listen(0, resolve));
	const { port } = probe.address() as { port: number };
	await new Promise<void>((resolve) => probe.close(() => resolve()));
	running = await start({ pack: '@openauto/example-oem', port, tunnel: false }, { log: () => {} });
});
afterAll(() => running?.close());

describe('smoke', () => {
	it('smoke passes against start() on localhost', async () => {
		const report = await smoke(running.url);
		expect(report.checks.filter((check) => !check.ok)).toEqual([]);
		expect(report.ok).toBe(true);
		const names = report.checks.map((check) => check.name);
		expect(names).toEqual(
			expect.arrayContaining([
				'health',
				'oauth discovery',
				'protected resource metadata',
				'mcp initialize',
				'transport errors keep their status',
			]),
		);
		expect(names.some((name) => name.startsWith('widget '))).toBe(true);
	});

	it('treats localhost and 127.0.0.1 as the same host as the advertised base URL', async () => {
		const report = await smoke(running.url.replace('127.0.0.1', 'localhost'));
		expect(report.checks.filter((check) => !check.ok)).toEqual([]);
		expect(report.ok).toBe(true);
	});

	it('compares URLs with loopback equivalence only', () => {
		expect(sameUrl('http://127.0.0.1:3200', 'http://localhost:3200/')).toBe(true);
		expect(sameUrl('http://[::1]:3200/mcp', 'http://localhost:3200/mcp')).toBe(true);
		expect(sameUrl('http://127.0.0.1:3200', 'http://localhost:3201')).toBe(false);
		expect(sameUrl('https://127.0.0.1:3200', 'http://localhost:3200')).toBe(false);
		expect(sameUrl('https://demo.example.com', 'http://localhost:3200')).toBe(false);
		expect(sameUrl(undefined, 'http://localhost:3200')).toBe(false);
	});

	it('reports a failed check instead of throwing when nothing answers', async () => {
		const report = await smoke('http://127.0.0.1:9');
		expect(report.ok).toBe(false);
		expect(report.checks[0]).toMatchObject({ name: 'health', ok: false });
	});
});
