/**
 * Mock OAuth 2.1 Server
 *
 * Implements the minimum OAuth 2.1 endpoints needed for MCP App host integration
 * with multi-scope support (profile, vehicles, scheduling).
 *
 * Endpoints:
 * - /.well-known/oauth-authorization-server (discovery)
 * - /.well-known/oauth-protected-resource (resource metadata)
 * - /register (dynamic client registration)
 * - /authorize (login form)
 * - /token (code exchange)
 */

import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { resolveLocalized } from '@openautoforum/brand-pack';
import type { Context, Hono } from 'hono';
import { z } from 'zod';
import { type BackendMessageKey, backendMessage } from './lib/backend-i18n.js';
import { normalizeLocale, resolveLocale } from './lib/locale-config.js';
import { createLogger } from './lib/logger.js';
import { getPackConfig, getRuntime } from './pack/active-pack.js';

const logger = createLogger('mock-oauth');

interface RegisteredClient {
	clientId: string;
	redirectUris: string[];
	registeredAt: number;
}

interface AuthorizationCode {
	code: string;
	clientId: string;
	redirectUri: string;
	userId: string;
	codeChallenge: string;
	codeChallengeMethod: string;
	scope: string;
	state?: string;
	createdAt: number;
}

const AuthorizeFormSchema = z.object({
	email: z.string().catch(''),
	client_id: z.string().catch(''),
	redirect_uri: z.string().catch(''),
	state: z.string().catch(''),
	code_challenge: z.string().catch(''),
	code_challenge_method: z.string().catch(''),
	scope: z.string().catch(''),
	lang: z.string().catch(''),
});

const TokenBodySchema = z.object({
	grant_type: z.string().catch(''),
	code: z.string().catch(''),
	code_verifier: z.string().optional(),
	client_id: z.string().catch(''),
});

function oauthLocale(c: Context, formLocale?: string): string {
	const hostLocale =
		normalizeLocale(formLocale) ??
		normalizeLocale(c.req.query('lang')) ??
		normalizeLocale(c.req.query('locale')) ??
		c.req
			.header('Accept-Language')
			?.split(',')
			.map((part) => normalizeLocale(part.split(';')[0]))
			.find(Boolean);
	return resolveLocale(hostLocale);
}

// In-memory and bounded: /register is unauthenticated and, with --tunnel, public.
const clients = new Map<string, RegisteredClient>();
const authCodes = new Map<string, AuthorizationCode>();

const CODE_EXPIRY_MS = 10 * 60 * 1000;
export const MAX_REGISTERED_CLIENTS = 1000;
export const MAX_PENDING_CODES = 1000;

/** Map insertion order is age order, so the first keys are the oldest entries. */
function evictOldest<K, V>(map: Map<K, V>, max: number): void {
	for (const key of map.keys()) {
		if (map.size <= max) return;
		map.delete(key);
	}
}

function sweepExpiredCodes(now = Date.now()): void {
	for (const [code, entry] of authCodes) {
		if (now - entry.createdAt > CODE_EXPIRY_MS) authCodes.delete(code);
	}
}

/** Test hook: the number of stored clients and codes. */
export function oauthStoreSizes(): { clients: number; codes: number } {
	sweepExpiredCodes();
	return { clients: clients.size, codes: authCodes.size };
}

/** RFC 7591 §2: redirect_uris is a non-empty array of absolute URLs; only http(s) is useful here. */
function parseRedirectUris(value: unknown): string[] | undefined {
	if (!Array.isArray(value) || value.length === 0) return undefined;
	for (const uri of value) {
		if (typeof uri !== 'string') return undefined;
		try {
			const { protocol } = new URL(uri);
			if (protocol !== 'https:' && protocol !== 'http:') return undefined;
		} catch {
			return undefined;
		}
	}
	return value as string[];
}

function escapeHtml(str: string): string {
	return str
		.replace(/&/g, '&amp;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

/** PKCE (RFC 7636) is mandatory and only S256 is accepted; an omitted method means "plain". */
function pkceRequestError(codeChallenge: string, codeChallengeMethod: string): string | undefined {
	if (!codeChallenge) return 'code_challenge is required (PKCE with S256)';
	if (codeChallengeMethod !== 'S256') return 'code_challenge_method must be S256';
	return undefined;
}

/** RFC 6749 §4.1.2.1: once client and redirect_uri are valid, errors go back to the client. */
function clientErrorRedirect(redirectUri: string, description: string, state: string): string {
	const redirect = new URL(redirectUri);
	redirect.searchParams.set('error', 'invalid_request');
	redirect.searchParams.set('error_description', description);
	if (state) redirect.searchParams.set('state', state);
	return redirect.href;
}

function verifyPkceS256(codeVerifier: string, codeChallenge: string): boolean {
	const hash = createHash('sha256').update(codeVerifier).digest('base64url');
	return hash === codeChallenge;
}

function mintToken(sub: string, secret: string, extraClaims?: Record<string, unknown>): string {
	const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
	const now = Math.floor(Date.now() / 1000);
	const payload = Buffer.from(JSON.stringify({ sub, iat: now, exp: now + 3600, ...extraClaims })).toString('base64url');
	const signature = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
	return `${header}.${payload}.${signature}`;
}

function verifyJwt(token: string): { sub: string; exp: number; scope?: string } | null {
	try {
		const parts = token.split('.');
		if (parts.length !== 3) return null;

		const [headerB64, payloadB64, signature] = parts;
		const expectedSig = createHmac('sha256', getRuntime().jwtSecret)
			.update(`${headerB64}.${payloadB64}`)
			.digest('base64url');

		const actual = Buffer.from(signature);
		const expected = Buffer.from(expectedSig);
		if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

		const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString());

		if (payload.exp && payload.exp < Date.now() / 1000) {
			return null;
		}

		// A shared JWT_SECRET must not let one deployment's tokens work on another.
		const { baseUrl } = getRuntime();
		if (payload.iss !== baseUrl || payload.aud !== baseUrl) return null;

		return payload;
	} catch {
		return null;
	}
}

export interface MockUser {
	id: string;
	email: string;
	displayName: string;
}

export interface OAuthServerOptions {
	baseUrl: string;
	mockUsers: MockUser[];
	scopes?: string[];
}

export function registerOAuthRoutes(app: Hono, options: OAuthServerOptions): void {
	const { baseUrl, mockUsers, scopes = ['profile', 'vehicles', 'scheduling'] } = options;

	app.get('/.well-known/oauth-authorization-server', (c) => {
		return c.json({
			issuer: baseUrl,
			authorization_endpoint: `${baseUrl}/authorize`,
			token_endpoint: `${baseUrl}/token`,
			registration_endpoint: `${baseUrl}/register`,
			response_types_supported: ['code'],
			grant_types_supported: ['authorization_code'],
			code_challenge_methods_supported: ['S256'],
			scopes_supported: scopes,
			token_endpoint_auth_methods_supported: ['none'],
		});
	});

	// RFC 9728 §3.1: the path-suffixed form describes the resource at that path (e.g. `${baseUrl}/mcp`).
	app.get('/.well-known/oauth-protected-resource/*', (c) => {
		const resourcePath = c.req.path.slice('/.well-known/oauth-protected-resource'.length);
		return c.json({
			resource: `${baseUrl}${resourcePath}`,
			authorization_servers: [baseUrl],
			scopes_supported: scopes,
		});
	});

	app.get('/.well-known/oauth-protected-resource', (c) => {
		return c.json({
			resource: baseUrl,
			authorization_servers: [baseUrl],
			scopes_supported: scopes,
		});
	});

	app.post('/register', async (c) => {
		const body = (await c.req.json().catch(() => ({}))) as { redirect_uris?: unknown };
		const redirectUris = parseRedirectUris(body?.redirect_uris);
		if (!redirectUris) {
			return c.json(
				{
					error: 'invalid_redirect_uri',
					error_description: 'redirect_uris must be a non-empty array of absolute http(s) URLs',
				},
				400,
			);
		}
		const clientId = `client-${randomUUID()}`;

		clients.set(clientId, {
			clientId,
			redirectUris,
			registeredAt: Date.now(),
		});
		evictOldest(clients, MAX_REGISTERED_CLIENTS);

		logger.info({ clientId }, 'Client registered');

		return c.json({
			client_id: clientId,
			client_id_issued_at: Math.floor(Date.now() / 1000),
			redirect_uris: redirectUris,
			grant_types: ['authorization_code'],
			response_types: ['code'],
			token_endpoint_auth_method: 'none',
		});
	});

	app.get('/authorize', (c) => {
		const clientId = c.req.query('client_id') || '';
		const redirectUri = c.req.query('redirect_uri') || '';
		const state = c.req.query('state') || '';
		const codeChallenge = c.req.query('code_challenge') || '';
		const codeChallengeMethod = c.req.query('code_challenge_method') || '';
		const scope = c.req.query('scope') || '';
		const error = c.req.query('error') || '';

		const client = clients.get(clientId);
		if (client?.redirectUris.includes(redirectUri)) {
			const pkceError = pkceRequestError(codeChallenge, codeChallengeMethod);
			if (pkceError) return c.redirect(clientErrorRedirect(redirectUri, pkceError, state));
		}

		return c.html(
			renderLoginPage({
				clientId,
				redirectUri,
				state,
				codeChallenge,
				codeChallengeMethod,
				scope,
				mockUsers,
				error,
				locale: oauthLocale(c),
			}),
		);
	});

	app.post('/authorize', async (c) => {
		const {
			email: rawEmail,
			client_id: clientId,
			redirect_uri: redirectUri,
			state,
			code_challenge: codeChallenge,
			code_challenge_method: codeChallengeMethod,
			scope,
			lang,
		} = AuthorizeFormSchema.parse(await c.req.parseBody());
		const email = rawEmail.trim().toLowerCase();
		const locale = oauthLocale(c, lang);
		const retry = (error: string) =>
			c.redirect(
				`/authorize?${new URLSearchParams({
					client_id: clientId,
					redirect_uri: redirectUri,
					state,
					code_challenge: codeChallenge,
					code_challenge_method: codeChallengeMethod,
					scope,
					lang: locale,
					error,
				})}`,
			);

		const client = clients.get(clientId);
		if (!client) return retry('invalid_client');
		if (!client.redirectUris.includes(redirectUri)) return retry('invalid_redirect_uri');
		const pkceError = pkceRequestError(codeChallenge, codeChallengeMethod);
		if (pkceError) return c.redirect(clientErrorRedirect(redirectUri, pkceError, state));

		const user = mockUsers.find((u) => u.email.toLowerCase() === email);
		if (!user) return retry('invalid_user');

		const code = randomUUID();
		sweepExpiredCodes();
		authCodes.set(code, {
			code,
			clientId,
			redirectUri,
			userId: user.id,
			codeChallenge,
			codeChallengeMethod,
			scope,
			state,
			createdAt: Date.now(),
		});
		evictOldest(authCodes, MAX_PENDING_CODES);

		logger.info({ email: user.email }, 'Login — auth code issued');

		const redirect = new URL(redirectUri);
		redirect.searchParams.set('code', code);
		if (state) redirect.searchParams.set('state', state);

		return c.redirect(redirect.href);
	});

	app.post('/token', async (c) => {
		const {
			grant_type: grantType,
			code,
			code_verifier: codeVerifier,
			client_id: clientId,
		} = TokenBodySchema.parse(await c.req.parseBody());

		if (grantType !== 'authorization_code') {
			return c.json({ error: 'unsupported_grant_type' }, 400);
		}

		const authCode = authCodes.get(code);
		if (!authCode) {
			return c.json(
				{
					error: 'invalid_grant',
					error_description: backendMessage('oauth.invalidCode', oauthLocale(c)),
				},
				400,
			);
		}

		if (Date.now() - authCode.createdAt > CODE_EXPIRY_MS) {
			authCodes.delete(code);
			return c.json(
				{
					error: 'invalid_grant',
					error_description: backendMessage('oauth.expiredCode', oauthLocale(c)),
				},
				400,
			);
		}

		if (authCode.clientId !== clientId) {
			return c.json(
				{
					error: 'invalid_grant',
					error_description: backendMessage('oauth.clientMismatch', oauthLocale(c)),
				},
				400,
			);
		}

		// /authorize only issues codes with an S256 challenge, so the verifier is always required.
		if (!codeVerifier || !verifyPkceS256(codeVerifier, authCode.codeChallenge)) {
			return c.json(
				{
					error: 'invalid_grant',
					error_description: backendMessage('oauth.invalidVerifier', oauthLocale(c)),
				},
				400,
			);
		}

		authCodes.delete(code);

		const now = Math.floor(Date.now() / 1000);
		const expiresIn = 2592000; // 30 days
		// Honor the scope the client requested at authorization time; fall back to all server scopes
		// if none were specified (backwards-compatible with clients that omit the scope parameter).
		const requestedScopes = authCode.scope ? authCode.scope.split(' ').filter((s) => scopes.includes(s)) : [];
		const grantedScopes = requestedScopes.length > 0 ? requestedScopes.join(' ') : scopes.join(' ');
		const accessToken = mintToken(authCode.userId, getRuntime().jwtSecret, {
			iss: baseUrl,
			aud: baseUrl,
			client_id: clientId,
			scope: grantedScopes,
			exp: now + expiresIn,
		});

		logger.info({ userId: authCode.userId }, 'Token issued');

		return c.json({
			access_token: accessToken,
			token_type: 'Bearer',
			expires_in: expiresIn,
			scope: grantedScopes,
		});
	});
}

function renderLoginPage(context: {
	clientId: string;
	redirectUri: string;
	state: string;
	codeChallenge: string;
	codeChallengeMethod: string;
	scope: string;
	mockUsers: MockUser[];
	error: string;
	locale: string;
}): string {
	const message = (key: BackendMessageKey) => escapeHtml(backendMessage(key, context.locale));
	const errorMessage =
		context.error === 'invalid_user' || context.error === 'invalid_client' || context.error === 'invalid_redirect_uri'
			? message(`oauth.${context.error}`)
			: '';

	const config = getPackConfig();
	const notice = resolveLocalized(config.notices.oauth, context.locale, config.defaultLocale);

	// email_off: Cloudflare (e.g. Quick Tunnels) would otherwise rewrite the demo addresses into obfuscated links.
	const demoAccounts = context.mockUsers.map((u) => `<code>${escapeHtml(u.email)}</code>`).join(', ');

	return `<!DOCTYPE html>
<html lang="${escapeHtml(context.locale)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${message('oauth.title')}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .login-container {
      background: white;
      border-radius: 16px;
      box-shadow: 0 25px 80px rgba(0, 0, 0, 0.4);
      max-width: 420px;
      width: 100%;
      padding: 48px 40px;
    }
    h1 { color: #1f2937; margin-bottom: 8px; font-size: 28px; text-align: center; font-weight: 700; }
    .subtitle { color: #6b7280; text-align: center; margin-bottom: 32px; font-size: 15px; line-height: 1.5; }
    .error { background: #fef2f2; border: 1px solid #fecaca; color: #dc2626; padding: 12px 16px; border-radius: 8px; margin-bottom: 24px; font-size: 14px; }
    form { display: flex; flex-direction: column; gap: 20px; }
    .field { display: flex; flex-direction: column; gap: 6px; }
    label { font-weight: 500; color: #374151; font-size: 14px; }
    input { padding: 14px 16px; border: 1.5px solid #e5e7eb; border-radius: 10px; font-size: 16px; transition: all 0.2s; outline: none; }
    input:focus { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1); }
    button { padding: 16px; background: #2563eb; color: white; border: none; border-radius: 10px; font-size: 16px; font-weight: 600; cursor: pointer; transition: all 0.2s; margin-top: 8px; }
    button:hover { background: #1d4ed8; }
    .hint { margin-top: 24px; padding: 16px; background: #f9fafb; border-radius: 10px; font-size: 13px; color: #6b7280; line-height: 1.6; }
    .hint strong { color: #374151; display: block; margin-bottom: 6px; }
    code { background: #e5e7eb; padding: 2px 6px; border-radius: 4px; font-size: 12px; color: #1f2937; }
  </style>
</head>
<body>
  <div class="login-container">
    <h1>${message('oauth.signIn')}</h1>
    <p class="subtitle">${message('oauth.subtitle')}</p>
    ${errorMessage ? `<div class="error">${errorMessage}</div>` : ''}
    <form method="POST" action="/authorize">
      <input type="hidden" name="client_id" value="${escapeHtml(context.clientId)}">
      <input type="hidden" name="redirect_uri" value="${escapeHtml(context.redirectUri)}">
      <input type="hidden" name="state" value="${escapeHtml(context.state)}">
      <input type="hidden" name="code_challenge" value="${escapeHtml(context.codeChallenge)}">
      <input type="hidden" name="code_challenge_method" value="${escapeHtml(context.codeChallengeMethod)}">
      <input type="hidden" name="scope" value="${escapeHtml(context.scope)}">
      <input type="hidden" name="lang" value="${escapeHtml(context.locale)}">
      <div class="field">
        <label for="email">${message('oauth.email')}</label>
        <input type="email" id="email" name="email" required placeholder="${message('oauth.emailPlaceholder')}" autocomplete="email">
      </div>
      <div class="field">
        <label for="password">${message('oauth.password')}</label>
        <input type="password" id="password" name="password" placeholder="${message('oauth.passwordPlaceholder')}" autocomplete="current-password">
      </div>
      <button type="submit">${message('oauth.signIn')}</button>
    </form>
    <div class="hint">
      <strong>${message('oauth.demoAccounts')}</strong>
      ${message('oauth.demoEmails')} <!--email_off-->${demoAccounts}<!--/email_off-->
      <br>${message('oauth.demoPassword')}
      ${notice ? `<p>${escapeHtml(notice)}</p>` : ''}
    </div>
  </div>
</body>
</html>`;
}

export interface TokenClaims {
	userId: string;
	scopes: string[];
}

/**
 * Mint a JWT for use in tests.
 *
 * Wraps the internal `mintToken` so tests can generate valid tokens without
 * access to the JWT secret. The resulting token is verifiable by
 * `extractTokenClaims` and exercises the real minting/verification path.
 *
 * @testOnly — exported for test helpers only; not intended for production use.
 */
export function mintTestToken(userId: string, scopes: string[]): string {
	const { baseUrl, jwtSecret } = getRuntime();
	return mintToken(userId, jwtSecret, { iss: baseUrl, aud: baseUrl, scope: scopes.join(' ') });
}

export function extractTokenClaims(token: string): TokenClaims | null {
	const payload = verifyJwt(token);
	if (!payload?.sub) return null;

	const scopeStr = payload.scope ?? '';

	return {
		userId: payload.sub,
		scopes: scopeStr ? scopeStr.split(' ') : [],
	};
}
