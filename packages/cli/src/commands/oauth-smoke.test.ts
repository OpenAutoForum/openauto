import { createServer } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { demoEmailsFromLoginPage, oauthSmoke, pickProtectedTool } from './oauth-smoke.js';
import { start } from './start.js';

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

/** Wraps fetch so `server/discover` answers as a 2025-era-only server would. */
function stubDiscoverWithoutModern() {
	const realFetch = globalThis.fetch;
	return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
		if (typeof init?.body === 'string' && init.body.includes('"server/discover"')) {
			const body = { jsonrpc: '2.0', id: 1, result: { supportedVersions: ['2025-11-25'] } };
			return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
		}
		return realFetch(input, init);
	});
}

describe('oauthSmoke', () => {
	it('oauth-smoke passes when the server offers 2026-07-28', async () => {
		const report = await oauthSmoke(running.url);
		expect(report.checks.find((check) => check.name === 'mcp 2026-07-28 discover')).toMatchObject({ ok: true });
	});

	it('oauth-smoke fails naming 2026-07-28 when discover does not offer it', async () => {
		stubDiscoverWithoutModern();
		const report = await oauthSmoke(running.url);
		expect(report.ok).toBe(false);
		const discover = report.checks.find((check) => check.name === 'mcp 2026-07-28 discover');
		expect(discover).toMatchObject({ ok: false });
		expect(discover?.detail).toContain('MCP server does not offer protocol 2026-07-28');
	});

	it('oauth-smoke passes against start() on localhost', async () => {
		const report = await oauthSmoke(running.url);
		expect(report.checks.filter((check) => !check.ok)).toEqual([]);
		expect(report.ok).toBe(true);
		expect(report.checks.map((check) => check.name)).toEqual(
			expect.arrayContaining(['protected tool discovery', 'register client', 'authorize', 'token', 'protected tool']),
		);
	});

	it('fails the authorize check for an account that is not a demo user', async () => {
		const report = await oauthSmoke(running.url, 'nobody@invalid.test');
		expect(report.ok).toBe(false);
		expect(report.checks.find((check) => check.name === 'authorize')?.ok).toBe(false);
	});

	it('reads demo accounts from a login page rewritten by Cloudflare e-mail obfuscation', () => {
		const key = 0x22;
		const encoded = [key, ...Buffer.from('demo.user@example.com')].map((b, i) => (i === 0 ? b : b ^ key));
		const hex = encoded.map((b) => b.toString(16).padStart(2, '0')).join('');
		const html = `<code><a href="/cdn-cgi/l/email-protection" data-cfemail="${hex}">[email protected]</a></code>`;
		expect(demoEmailsFromLoginPage(html)).toEqual(['demo.user@example.com']);
	});

	it('picks an OAuth-only tool without required arguments, preferring read-only, with its scopes', () => {
		const oauth = (scopes: string[]) => ({ _meta: { securitySchemes: [{ type: 'oauth2', scopes }] } });
		const tools = [
			{ name: 'public_search', _meta: { securitySchemes: [{ type: 'noauth' }] } },
			{
				name: 'mixed',
				_meta: { securitySchemes: [{ type: 'noauth' }, { type: 'oauth2', scopes: ['profile'] }] },
			},
			{ name: 'needs_args', inputSchema: { required: ['vin'] }, ...oauth(['vehicles']) },
			{ name: 'launcher', ...oauth(['profile', 'scheduling']) },
			{ name: 'read_profile', annotations: { readOnlyHint: true }, ...oauth(['profile']) },
		];
		expect(pickProtectedTool(tools)).toEqual({ name: 'read_profile', scopes: ['profile'] });
		expect(pickProtectedTool(tools.slice(0, 4))).toEqual({ name: 'launcher', scopes: ['profile', 'scheduling'] });
		expect(pickProtectedTool(tools.slice(0, 3))).toBeUndefined();
	});
});
