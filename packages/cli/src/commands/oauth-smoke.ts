import { createHash, randomBytes } from 'node:crypto';
import { assert, CheckList, normalizeBaseUrl, type SmokeReport, sameUrl } from '../lib/checks.js';
import { assertOffersModernProtocol, INITIALIZE_PARAMS, mcpClient } from '../lib/mcp-client.js';

const REDIRECT_URI = 'http://localhost:9876/openauto-smoke-callback';
const DEMO_EMAIL_PATTERN = /<code>([^<\s]+@[^<\s]+)<\/code>/g;
// Cloudflare (including Quick Tunnels) rewrites e-mail addresses in HTML into XOR-encoded `data-cfemail` attributes.
const CF_EMAIL_PATTERN = /data-cfemail="([0-9a-f]+)"/gi;

function decodeCfEmail(hex: string): string {
	const bytes = hex.match(/../g)?.map((pair) => Number.parseInt(pair, 16)) ?? [];
	const [key = 0, ...rest] = bytes;
	return String.fromCharCode(...rest.map((byte) => byte ^ key));
}

export function demoEmailsFromLoginPage(html: string): string[] {
	return [
		...[...html.matchAll(DEMO_EMAIL_PATTERN)].map((match) => match[1]),
		...[...html.matchAll(CF_EMAIL_PATTERN)].map((match) => decodeCfEmail(match[1])),
	];
}

interface ListedTool {
	name: string;
	inputSchema?: { required?: string[] };
	annotations?: { readOnlyHint?: boolean };
	securitySchemes?: SecurityScheme[];
	_meta?: { securitySchemes?: SecurityScheme[] };
}
type SecurityScheme = { type: string; scopes?: string[] };

/**
 * A tool that requires OAuth (no `noauth` alternative) and can be called without arguments,
 * preferring read-only ones. Returns the tool name and the scopes it declares.
 */
export function pickProtectedTool(tools: ListedTool[]): { name: string; scopes: string[] } | undefined {
	const candidates = tools.flatMap((tool) => {
		const schemes = tool.securitySchemes ?? tool._meta?.securitySchemes ?? [];
		const oauth = schemes.find((scheme) => scheme.type === 'oauth2');
		if (!oauth || schemes.some((scheme) => scheme.type === 'noauth')) return [];
		if ((tool.inputSchema?.required ?? []).length > 0) return [];
		return [{ name: tool.name, scopes: oauth.scopes ?? [], readOnly: tool.annotations?.readOnlyHint === true }];
	});
	const chosen = candidates.find((tool) => tool.readOnly) ?? candidates[0];
	return chosen && { name: chosen.name, scopes: chosen.scopes };
}

/** Mock OAuth round trip: register → authorize as a demo user → token → call a protected tool. */
export async function oauthSmoke(baseUrl: string, account?: string): Promise<SmokeReport> {
	const list = new CheckList();
	const base = normalizeBaseUrl(baseUrl);
	const verifier = randomBytes(48).toString('base64url');
	const challenge = createHash('sha256').update(verifier).digest('base64url');
	const state = randomBytes(8).toString('hex');

	const tool = await list.run('protected tool discovery', async () => {
		const tools = (await mcpClient(base)('tools/list')).result?.tools as ListedTool[] | undefined;
		const picked = pickProtectedTool(tools ?? []);
		assert(picked, 'no OAuth-only tool without required arguments was found in tools/list');
		return { value: picked, detail: `${picked.name} (${picked.scopes.join(' ') || 'no scopes'})` };
	});
	if (!tool) return list.report();

	const clientId = await list.run('register client', async () => {
		const response = await fetch(`${base}/register`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ redirect_uris: [REDIRECT_URI] }),
			signal: AbortSignal.timeout(15_000),
		});
		assert(response.status === 200, `HTTP ${response.status}`);
		const body = (await response.json()) as { client_id?: string };
		assert(body.client_id, 'no client_id returned');
		return { value: body.client_id };
	});
	if (!clientId) return list.report();

	const parameters = {
		client_id: clientId,
		redirect_uri: REDIRECT_URI,
		state,
		code_challenge: challenge,
		code_challenge_method: 'S256',
		scope: tool.scopes.join(' '),
	};

	const email = await list.run('login page', async () => {
		const response = await fetch(`${base}/authorize?${new URLSearchParams(parameters)}`, {
			signal: AbortSignal.timeout(15_000),
		});
		assert(response.status === 200, `HTTP ${response.status}`);
		const demoEmails = demoEmailsFromLoginPage(await response.text());
		assert(demoEmails.length > 0, 'login page lists no demo accounts');
		return { value: account ?? demoEmails[0], detail: `${demoEmails.length} demo accounts` };
	});
	if (!email) return list.report();

	const code = await list.run('authorize', async () => {
		const response = await fetch(`${base}/authorize`, {
			method: 'POST',
			redirect: 'manual',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({ ...parameters, email }),
			signal: AbortSignal.timeout(15_000),
		});
		assert(response.status === 302, `HTTP ${response.status}`);
		const location = new URL(response.headers.get('location') ?? '', base);
		assert(location.origin === new URL(REDIRECT_URI).origin, `sign-in as ${email} was rejected`);
		assert(location.searchParams.get('state') === state, 'state was not echoed back');
		const authCode = location.searchParams.get('code');
		assert(authCode, 'no authorization code returned');
		return { value: authCode, detail: `signed in as ${email}` };
	});
	if (!code) return list.report();

	const token = await list.run('token', async () => {
		const response = await fetch(`${base}/token`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({
				grant_type: 'authorization_code',
				client_id: clientId,
				code,
				code_verifier: verifier,
			}),
			signal: AbortSignal.timeout(15_000),
		});
		assert(response.status === 200, `HTTP ${response.status}`);
		const body = (await response.json()) as { access_token?: string; scope?: string };
		assert(body.access_token, 'no access_token returned');
		return { value: body.access_token, detail: `scope ${body.scope}` };
	});
	if (!token) return list.report();

	await list.run('mcp 2026-07-28 discover', async () => {
		const versions = await assertOffersModernProtocol(base, token);
		return { value: true, detail: versions.join(', ') };
	});

	await list.run('protected tool', async () => {
		const rpc = mcpClient(base, token);
		await rpc('initialize', INITIALIZE_PARAMS);
		const anonymous = (await mcpClient(base)('tools/call', { name: tool.name, arguments: {} })).result;
		const challenge = (anonymous?._meta?.['mcp/www_authenticate'] as unknown[] | undefined)?.[0];
		assert(typeof challenge === 'string', `${tool.name} did not ask an anonymous caller to sign in`);
		const metadataUrl = /^Bearer .*resource_metadata="([^"]+)"/.exec(challenge)?.[1];
		assert(
			metadataUrl && sameUrl(metadataUrl, `${base}/.well-known/oauth-protected-resource`),
			`${tool.name} sign-in challenge does not point at this server's resource metadata: ${challenge}`,
		);
		const result = (await rpc('tools/call', { name: tool.name, arguments: {} })).result;
		assert(result && !result.isError, `${tool.name} failed with the token`);
		assert(!result._meta?.['mcp/www_authenticate'], `${tool.name} still asks for sign-in with the token`);
		return { value: true, detail: tool.name };
	});

	return list.report();
}
