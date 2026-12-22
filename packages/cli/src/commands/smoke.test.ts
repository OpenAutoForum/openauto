import { createServer } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { start } from './start.js';
import { sameUrl } from '../lib/checks.js';
import { smoke } from './smoke.js';

let running: { url: string; close(): Promise<void> };

beforeAll(async () => {
	const probe = createServer();
	await new Promise<void>((resolve) => probe.listen(0, resolve));
	const { port } = probe.address() as { port: number };
	await new Promise<void>((resolve) => probe.close(() => resolve()));
	running = await start({ pack: '@openautoforum/example-oem', port, tunnel: false }, { log: () => {} });
});
afterAll(() => running?.close());
afterEach(() => vi.restoreAllMocks());

/** Wraps fetch so `server/discover` answers with the given response. */
function stubDiscover(response: () => Response) {
	const realFetch = globalThis.fetch;
	return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
		if (typeof init?.body === 'string' && init.body.includes('"server/discover"')) return response();
		return realFetch(input, init);
	});
}

/** Wraps fetch so `server/discover` answers as a 2025-era-only server would. */
function stubDiscoverWithoutModern() {
	const body = { jsonrpc: '2.0', id: 1, result: { supportedVersions: ['2025-11-25'] } };
	return stubDiscover(() => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } }));
}

describe('smoke', () => {
	it('smoke passes when the server offers 2026-07-28', async () => {
		const report = await smoke(running.url);
		const discover = report.checks.find((check) => check.name === 'mcp 2026-07-28 discover');
		expect(discover).toMatchObject({ ok: true });
	});

	it('smoke fails naming 2026-07-28 when discover does not offer it', async () => {
		stubDiscoverWithoutModern();
		const report = await smoke(running.url);
		expect(report.ok).toBe(false);
		const discover = report.checks.find((check) => check.name === 'mcp 2026-07-28 discover');
		expect(discover).toMatchObject({ ok: false });
		expect(discover?.detail).toContain('MCP server does not offer protocol 2026-07-28');
	});

	it('smoke reports the HTTP status and JSON-RPC error when discover is rejected', async () => {
		const body = { jsonrpc: '2.0', id: 1, error: { code: -32600, message: 'Unsupported protocol version' } };
		stubDiscover(
			() => new Response(JSON.stringify(body), { status: 400, headers: { 'content-type': 'application/json' } }),
		);
		const discover = (await smoke(running.url)).checks.find((check) => check.name === 'mcp 2026-07-28 discover');
		expect(discover).toMatchObject({ ok: false });
		expect(discover?.detail).toContain('HTTP 400: Unsupported protocol version');
	});

	it('smoke reports the HTTP status when discover returns a non-JSON body', async () => {
		stubDiscover(() => new Response('Forbidden', { status: 403, headers: { 'content-type': 'text/plain' } }));
		const discover = (await smoke(running.url)).checks.find((check) => check.name === 'mcp 2026-07-28 discover');
		expect(discover).toMatchObject({ ok: false });
		expect(discover?.detail).toContain('HTTP 403: response is not JSON');
		expect(discover?.detail).not.toContain('SyntaxError');
	});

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
