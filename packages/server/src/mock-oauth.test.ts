import { Hono } from 'hono';
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	extractTokenClaims,
	MAX_REGISTERED_CLIENTS,
	mintTestToken,
	oauthStoreSizes,
	registerOAuthRoutes,
} from './mock-oauth.js';
import { activatePack, resetActivePack } from './pack/active-pack.js';
import { testPack } from './test-support/test-pack.js';

const users = [{ id: 'user-1', email: 'demo@example.com', displayName: 'Demo' }];
const form = { 'content-type': 'application/x-www-form-urlencoded' };
const json = { 'content-type': 'application/json' };
const REDIRECT = 'https://chat.example.com/callback';
const CHALLENGE = createHash('sha256').update('verifier').digest('base64url');

async function register(app: Hono, redirectUris: unknown = [REDIRECT]) {
	return app.request('/register', {
		method: 'POST',
		headers: json,
		body: JSON.stringify({ redirect_uris: redirectUris }),
	});
}

async function clientId(app: Hono, redirectUris: unknown = [REDIRECT]): Promise<string> {
	return ((await (await register(app, redirectUris)).json()) as { client_id: string }).client_id;
}

function authorize(app: Hono, fields: Record<string, string>) {
	return app.request('/authorize', {
		method: 'POST',
		headers: form,
		body: new URLSearchParams({
			email: 'demo@example.com',
			redirect_uri: REDIRECT,
			state: 'st',
			code_challenge: CHALLENGE,
			code_challenge_method: 'S256',
			scope: 'profile',
			...fields,
		}),
	});
}

describe('mock OAuth', () => {
	let app: Hono;
	beforeEach(() => {
		activatePack(testPack, { baseUrl: 'https://demo.example', locale: undefined });
		app = new Hono();
		registerOAuthRoutes(app, { baseUrl: 'https://demo.example', mockUsers: users });
	});
	afterEach(() => resetActivePack());

	it('authorizes an injected user and issues a code', async () => {
		const registered = (await (
			await app.request('/register', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ redirect_uris: ['https://chat.example.com/callback'] }),
			})
		).json()) as { client_id: string };
		const response = await app.request('/authorize', {
			method: 'POST',
			headers: form,
			body: new URLSearchParams({
				email: 'demo@example.com',
				client_id: registered.client_id,
				redirect_uri: 'https://chat.example.com/callback',
				state: 'st',
				code_challenge: CHALLENGE,
				code_challenge_method: 'S256',
				scope: 'profile vehicles scheduling',
			}),
		});
		expect(response.status).toBe(302);
		expect(response.headers.get('location')).toContain('https://chat.example.com/callback?code=');
	});

	it('requires PKCE with S256 and returns the error to the client redirect', async () => {
		const id = await clientId(app);
		for (const fields of <Record<string, string>[]>[
			{ code_challenge: '' },
			{ code_challenge_method: 'plain' },
			{ code_challenge_method: '' },
		]) {
			const response = await authorize(app, { client_id: id, ...fields });
			expect(response.status).toBe(302);
			const location = new URL(response.headers.get('location') ?? '');
			expect(location.origin + location.pathname).toBe(REDIRECT);
			expect(location.searchParams.get('error')).toBe('invalid_request');
			expect(location.searchParams.get('state')).toBe('st');
			expect(location.searchParams.get('code')).toBeNull();
		}
		const page = await app.request(`/authorize?${new URLSearchParams({ client_id: id, redirect_uri: REDIRECT })}`);
		expect(page.status).toBe(302);
		expect(page.headers.get('location')).toContain('error=invalid_request');
		const metadata = await (await app.request('/.well-known/oauth-authorization-server')).json();
		expect(metadata.code_challenge_methods_supported).toEqual(['S256']);
	});

	it('rejects registrations without a non-empty array of http(s) redirect URIs', async () => {
		for (const bad of ['https://chat.example.com/callback', [], ['not a url'], ['javascript:alert(1)'], [42], null]) {
			const response = await register(app, bad);
			expect(response.status).toBe(400);
			expect(((await response.json()) as { error: string }).error).toBe('invalid_redirect_uri');
		}
		expect((await register(app, ['http://localhost:9999/cb', REDIRECT])).status).toBe(200);
	});

	it('matches redirect_uri exactly against the registered list', async () => {
		const id = await clientId(app, ['https://evil.example.net/cb']);
		for (const redirect_uri of [
			'https://evil.example.net',
			'https://evil.example.net/c',
			'https://evil.example.net/cb/x',
		]) {
			const response = await authorize(app, { client_id: id, redirect_uri });
			const location = new URL(response.headers.get('location') ?? '', 'https://demo.example');
			expect(location.pathname).toBe('/authorize');
			expect(location.searchParams.get('error')).toBe('invalid_redirect_uri');
		}
		const ok = await authorize(app, { client_id: id, redirect_uri: 'https://evil.example.net/cb' });
		expect(ok.headers.get('location')).toContain('https://evil.example.net/cb?code=');
	});

	it('caps registered clients, evicting the oldest', async () => {
		const first = await clientId(app);
		for (let i = 0; i < MAX_REGISTERED_CLIENTS; i++) await register(app);
		expect(oauthStoreSizes().clients).toBe(MAX_REGISTERED_CLIENTS);
		const response = await authorize(app, { client_id: first });
		expect(response.headers.get('location')).toContain('error=invalid_client');
	});

	it('sweeps expired authorization codes', async () => {
		vi.useFakeTimers({ now: Date.now(), toFake: ['Date'] });
		try {
			const id = await clientId(app);
			expect((await authorize(app, { client_id: id })).headers.get('location')).toContain('code=');
			expect(oauthStoreSizes().codes).toBeGreaterThan(0);
			vi.setSystemTime(Date.now() + 11 * 60 * 1000);
			expect(oauthStoreSizes().codes).toBe(0);
		} finally {
			vi.useRealTimers();
		}
	});

	it('rejects tokens issued for another base URL or with a tampered signature', () => {
		const token = mintTestToken('user-1', ['profile']);
		expect(extractTokenClaims(`${token}x`)).toBeNull();
		expect(extractTokenClaims(`${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`)).toBeNull();
		activatePack(testPack, { baseUrl: 'https://other.example', locale: undefined });
		expect(extractTokenClaims(token)).toBeNull();
	});

	it('describes the path-suffixed protected resource as that path (RFC 9728)', async () => {
		const mcp = await (await app.request('/.well-known/oauth-protected-resource/mcp')).json();
		expect(mcp).toMatchObject({
			resource: 'https://demo.example/mcp',
			authorization_servers: ['https://demo.example'],
		});
		const root = await (await app.request('/.well-known/oauth-protected-resource')).json();
		expect(root.resource).toBe('https://demo.example');
	});

	it('opts the demo-account emails out of Cloudflare email obfuscation', async () => {
		const html = await (await app.request('/authorize')).text();
		expect(html).toMatch(/<!--email_off--><code>demo@example\.com<\/code><!--\/email_off-->/);
	});

	it('defaults to the pack locale and allows lang/header overrides', async () => {
		const en = await (await app.request('/authorize')).text();
		expect(en).toContain('<html lang="en-US">');
		expect(en).toContain('Sign In');
		const pt = await (await app.request('/authorize?lang=PT_br')).text();
		expect(pt).toContain('<html lang="pt-BR">');
		expect(pt).toContain('Contas de demonstração');
		const es = await (await app.request('/authorize', { headers: { 'Accept-Language': 'es-MX,es;q=0.9' } })).text();
		expect(es).toContain('<html lang="es-MX">');
	});

	it('a forced runtime locale wins over lang', async () => {
		activatePack(testPack, { baseUrl: 'https://demo.example', locale: 'pt' });
		expect(await (await app.request('/authorize?lang=en-US')).text()).toContain('<html lang="pt-BR">');
	});

	it('preserves encoded OAuth parameters, scope and language through error retries', async () => {
		const params = {
			email: 'unknown@example.com',
			client_id: 'client&x',
			redirect_uri: 'https://example.com/cb?a=1&b=2',
			state: 'a&b+#?',
			code_challenge: 'challenge+&',
			code_challenge_method: 'S256',
			scope: 'profile vehicles',
			lang: 'en-US',
		};
		const response = await app.request('/authorize', {
			method: 'POST',
			body: new URLSearchParams(params),
			headers: form,
		});
		const retry = new URL(response.headers.get('location') ?? '', 'https://demo.example');
		for (const key of Object.keys(params).filter((k) => k !== 'email'))
			expect(retry.searchParams.get(key)).toBe(params[key as keyof typeof params]);
		expect(retry.searchParams.get('error')).toBe('invalid_client');
		const html = await (await app.request(`${retry.pathname}${retry.search}`)).text();
		expect(html).toContain('Invalid client. Please try again.');
		expect(html).toContain('value="a&amp;b+#?"');
	});

	it('never echoes arbitrary errors as HTML', async () => {
		const malicious = await (await app.request('/authorize?error=%3Cscript%3Ealert(1)%3C/script%3E')).text();
		expect(malicious).not.toContain('<script>alert');
	});

	it('keeps protocol error codes unchanged while translating descriptions', async () => {
		const response = await app.request('/token?lang=pt-BR', {
			method: 'POST',
			headers: form,
			body: new URLSearchParams({ grant_type: 'authorization_code', code: 'missing' }),
		});
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({
			error: 'invalid_grant',
			error_description: 'Código de autorização inválido',
		});
	});

	it('signs tokens with the runtime JWT secret, never process.env', () => {
		const token = mintTestToken('user-1', ['profile']);
		expect(extractTokenClaims(token)).toEqual({ userId: 'user-1', scopes: ['profile'] });
		activatePack(testPack, { baseUrl: 'https://demo.example', jwtSecret: 'another-secret' });
		expect(extractTokenClaims(token)).toBeNull();
		expect(extractTokenClaims(mintTestToken('user-2', []))).toEqual({ userId: 'user-2', scopes: [] });
	});
});
