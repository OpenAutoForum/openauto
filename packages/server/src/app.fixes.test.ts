import { createHash, randomBytes } from 'node:crypto';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';
import { extractTokenClaims } from './mock-oauth.js';
import { resetActivePack } from './pack/active-pack.js';
import { testPack } from './test-support/test-pack.js';

const runtime = { baseUrl: 'https://example.test' };
const init = {
	jsonrpc: '2.0',
	id: 1,
	method: 'initialize',
	params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } },
};
const mcpHeaders = {
	'content-type': 'application/json',
	accept: 'application/json, text/event-stream',
	host: 'example.test',
};

afterEach(() => {
	vi.restoreAllMocks();
	resetActivePack();
});

describe('/mcp errors and transport mode', () => {
	it('returns a JSON 500 without a stack trace when the handler fails', async () => {
		const { app } = await createApp(testPack, runtime);
		vi.spyOn(WebStandardStreamableHTTPServerTransport.prototype, 'handleRequest').mockRejectedValue(
			new Error('boom at /secret/path.ts:1:1'),
		);
		const res = await app.request('/mcp', { method: 'POST', headers: mcpHeaders, body: JSON.stringify(init) });
		expect(res.status).toBe(500);
		const text = await res.text();
		expect(JSON.parse(text)).toEqual({ error: 'Internal server error' });
		expect(text).not.toContain('boom');
		expect(text).not.toContain('.ts');
	});

	it('answers text/event-stream by default when the client accepts it', async () => {
		const { app } = await createApp(testPack, runtime);
		const res = await app.request('/mcp', { method: 'POST', headers: mcpHeaders, body: JSON.stringify(init) });
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type') ?? '').toContain('text/event-stream');
		await res.body?.cancel();
	});
});

describe('assets traversal', () => {
	it('returns 403 for an absolute path that escapes the assets dir, and never 200 for ../ forms', async () => {
		const { app } = await createApp(testPack, runtime);
		// WHATWG URL parsing normalizes literal dot segments, so the guard is reached through a double slash,
		// which makes path.resolve treat the remainder as absolute.
		const escaped = await app.fetch(new Request('https://example.test/assets//etc/hosts'));
		expect(escaped.status).toBe(403);
		for (const path of ['/assets/../package.json', '/assets/..%2fpackage.json', '/assets/%2e%2e%2fpackage.json']) {
			const res = await app.fetch(new Request(`https://example.test${path}`));
			expect(res.status).not.toBe(200);
		}
	});
});

describe('OAuth end to end with PKCE', () => {
	it('register, authorize, token with S256; wrong verifier fails; token is usable', async () => {
		const { app } = await createApp(testPack, runtime);
		const redirect = 'https://chat.example.com/callback';
		const { client_id } = (await (
			await app.request('/register', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ redirect_uris: [redirect] }),
			})
		).json()) as { client_id: string };

		const issueCode = async (verifier: string) => {
			const res = await app.request('/authorize', {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams({
					email: 'taylor.morgan@example.com',
					client_id,
					redirect_uri: redirect,
					state: 's1',
					code_challenge: createHash('sha256').update(verifier).digest('base64url'),
					code_challenge_method: 'S256',
					scope: 'profile vehicles',
				}),
			});
			expect(res.status).toBe(302);
			return new URL(res.headers.get('location') ?? '').searchParams.get('code') ?? '';
		};
		const exchange = (code: string, verifier: string) =>
			app.request('/token', {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: verifier, client_id }),
			});

		const verifier = randomBytes(32).toString('base64url');
		const bad = await exchange(await issueCode(verifier), 'wrong-verifier');
		expect(bad.status).toBe(400);
		expect(((await bad.json()) as { error: string }).error).toBe('invalid_grant');

		const ok = await exchange(await issueCode(verifier), verifier);
		expect(ok.status).toBe(200);
		const token = (await ok.json()) as { access_token: string; scope: string };
		expect(token.scope).toBe('profile vehicles');
		const payload = JSON.parse(Buffer.from(token.access_token.split('.')[1], 'base64url').toString());
		expect(payload).toMatchObject({ iss: runtime.baseUrl, aud: runtime.baseUrl, scope: 'profile vehicles' });
		expect(payload.sub).toBe('cust-test-001');

		// No protected tool exists yet: assert the claims perToolAuth would attach.
		expect(extractTokenClaims(token.access_token)).toEqual({
			userId: 'cust-test-001',
			scopes: ['profile', 'vehicles'],
		});
		const mcp = await app.request('/mcp', {
			method: 'POST',
			headers: { ...mcpHeaders, authorization: `Bearer ${token.access_token}` },
			body: JSON.stringify(init),
		});
		expect(mcp.status).toBe(200);
		await mcp.body?.cancel();
	});
});
