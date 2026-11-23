import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';
import { mintTestToken } from './mock-oauth.js';
import { resetActivePack } from './pack/active-pack.js';
import type { RuntimeConfig } from './runtime.js';
import { testPack } from './test-support/test-pack.js';

const warnMock = vi.hoisted(() => vi.fn());
vi.mock('./lib/logger.js', () => ({
	createLogger: () => ({ warn: warnMock, info: vi.fn(), debug: vi.fn(), error: vi.fn() }),
}));

const MODERN = '2026-07-28';
const LEGACY = '2025-11-25';
const runtime: RuntimeConfig = { baseUrl: 'https://example.test' };
const accept = 'application/json, text/event-stream';
const envelope = {
	'io.modelcontextprotocol/protocolVersion': MODERN,
	'io.modelcontextprotocol/clientInfo': { name: 't', version: '1' },
	'io.modelcontextprotocol/clientCapabilities': {},
};

interface RpcResponse {
	result?: Record<string, unknown> & { _meta?: Record<string, unknown> };
	error?: { code: number; message: string };
}

afterEach(() => {
	resetActivePack();
	warnMock.mockClear();
});

type App = Awaited<ReturnType<typeof createApp>>['app'];

async function post(app: App, headers: Record<string, string>, body: unknown): Promise<Response> {
	return await app.fetch(
		new Request('https://example.test/mcp', {
			method: 'POST',
			headers: { 'content-type': 'application/json', accept, host: 'example.test', ...headers },
			body: JSON.stringify(body),
		}),
	);
}

function legacy(app: App, method: string, params: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
	return post(app, headers, { jsonrpc: '2.0', id: 1, method, params });
}

/** A 2026-07-28 request: the per-request `_meta` envelope plus the SEP-2243 standard headers. */
function modern(app: App, method: string, params: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
	const name: Record<string, string> = typeof params.name === 'string' ? { 'mcp-name': params.name } : {};
	return post(
		app,
		{ 'mcp-protocol-version': MODERN, 'mcp-method': method, ...name, ...headers },
		{ jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: envelope } },
	);
}

const initialize = {
	protocolVersion: LEGACY,
	capabilities: {},
	clientInfo: { name: 't', version: '1' },
};

/** Reads a JSON-RPC response from either a JSON body or an SSE stream. */
async function rpc(res: Response): Promise<RpcResponse> {
	const text = await res.text();
	if (!(res.headers.get('content-type') ?? '').includes('text/event-stream')) return JSON.parse(text) as RpcResponse;
	const data = text
		.split('\n')
		.filter((line) => line.startsWith('data: '))
		.map((line) => JSON.parse(line.slice(6)) as RpcResponse & { id?: unknown })
		.find((message) => message.id !== undefined);
	if (!data) throw new Error(`no JSON-RPC response in: ${text}`);
	return data;
}

const isJson = (res: Response) => (res.headers.get('content-type') ?? '').startsWith('application/json');

describe('/mcp serves both protocol eras', () => {
	it('legacy initialize with protocolVersion 2025-11-25 returns 200 and protocolVersion 2025-11-25', async () => {
		const { app } = await createApp(testPack, runtime);
		const res = await legacy(app, 'initialize', initialize);
		expect(res.status).toBe(200);
		expect((await rpc(res)).result?.protocolVersion).toBe(LEGACY);
	});

	it('server/discover lists 2026-07-28 in supported versions', async () => {
		const { app } = await createApp(testPack, runtime);
		const res = await modern(app, 'server/discover');
		expect(res.status).toBe(200);
		expect((await rpc(res)).result?.supportedVersions).toContain(MODERN);
	});

	it('modern tools/list with the 2026-07-28 _meta envelope returns the tool list', async () => {
		const { app } = await createApp(testPack, runtime);
		const res = await modern(app, 'tools/list');
		expect(res.status).toBe(200);
		const tools = (await rpc(res)).result?.tools as { name: string }[];
		expect(tools.map((tool) => tool.name)).toContain('get_customer_profile');
	});

	it('with jsonResponse, legacy initialize and tools/call answer application/json', async () => {
		const { app } = await createApp(testPack, { ...runtime, jsonResponse: true });
		const init = await legacy(app, 'initialize', initialize);
		expect(init.status).toBe(200);
		expect(isJson(init)).toBe(true);
		expect((await rpc(init)).result?.protocolVersion).toBe(LEGACY);
		const call = await legacy(app, 'tools/call', { name: 'get_system_capabilities', arguments: {} });
		expect(call.status).toBe(200);
		expect(isJson(call)).toBe(true);
		expect((await rpc(call)).result?.isError).not.toBe(true);
	});

	it('with jsonResponse, modern tools/list answers application/json', async () => {
		const { app } = await createApp(testPack, { ...runtime, jsonResponse: true });
		const res = await modern(app, 'tools/list');
		expect(res.status).toBe(200);
		expect(isJson(res)).toBe(true);
		expect((((await rpc(res)).result?.tools as unknown[] | undefined) ?? []).length).toBeGreaterThan(0);
	});

	it.each([
		['legacy', legacy],
		['modern', modern],
	])(
		'authenticated tools/call on an auth-gated tool sees the token claims; unauthenticated gets the auth challenge result (%s)',
		async (_era, send) => {
			const { app } = await createApp(testPack, runtime);
			const call = { name: 'get_customer_profile', arguments: {} };

			const anonymous = (await rpc(await send(app, 'tools/call', call))).result;
			expect(anonymous?._meta?.['mcp/www_authenticate']).toBeDefined();

			const authorization = `Bearer ${mintTestToken('cust-test-001', ['profile'])}`;
			const signedIn = (await rpc(await send(app, 'tools/call', call, { authorization }))).result;
			expect(signedIn?.isError).not.toBe(true);
			expect(signedIn?._meta?.['mcp/www_authenticate']).toBeUndefined();
			expect(signedIn?.structuredContent).toMatchObject({ customerKey: 'cust-test-001' });
		},
	);
});

describe('/mcp Host header validation (DNS rebinding)', () => {
	const loopback: RuntimeConfig = { ...runtime, host: '127.0.0.1' };

	it('Host equal to the BASE_URL host passes; Host evil.example on a loopback bind gets 403', async () => {
		const { app } = await createApp(testPack, loopback);
		const ok = await modern(app, 'tools/list', {}, { host: 'example.test' });
		expect(ok.status).toBe(200);
		const local = await legacy(app, 'initialize', initialize, { host: '127.0.0.1:3200' });
		expect(local.status).toBe(200);
		expect(warnMock).not.toHaveBeenCalledWith(expect.anything(), 'MCP request rejected by Host validation');
		const evil = await legacy(app, 'initialize', initialize, { host: 'evil.example' });
		expect(evil.status).toBe(403);
		expect(warnMock).toHaveBeenCalledWith(
			expect.objectContaining({ host: 'evil.example', allowedHosts: expect.arrayContaining(['example.test']) }),
			'MCP request rejected by Host validation',
		);
	});

	it('validates on a wildcard bind when BASE_URL names a public host', async () => {
		const { app } = await createApp(testPack, { ...runtime, host: '0.0.0.0' });
		expect((await legacy(app, 'initialize', initialize, { host: 'example.test' })).status).toBe(200);
		expect((await legacy(app, 'initialize', initialize, { host: 'evil.example' })).status).toBe(403);
	});

	it('does not validate on a wildcard bind when no public host is known', async () => {
		const { app } = await createApp(testPack, { baseUrl: 'http://localhost:3200', host: '0.0.0.0' });
		expect((await legacy(app, 'initialize', initialize, { host: '192.168.1.20:3200' })).status).toBe(200);
	});
});

describe('/mcp Origin validation (DNS rebinding)', () => {
	const local: RuntimeConfig = { baseUrl: 'http://127.0.0.1:3200', host: '127.0.0.1' };
	const host = '127.0.0.1:3200';

	it('rejects a foreign Origin with 403 on a local BASE_URL and admits localhost or no Origin', async () => {
		const { app } = await createApp(testPack, local);
		expect((await legacy(app, 'initialize', initialize, { host })).status).toBe(200);
		expect((await legacy(app, 'initialize', initialize, { host, origin: 'http://localhost:6274' })).status).toBe(200);
		const evil = await modern(app, 'tools/list', {}, { host, origin: 'https://evil.example' });
		expect(evil.status).toBe(403);
		expect(warnMock).toHaveBeenCalledWith(
			{ origin: 'https://evil.example' },
			'MCP request rejected by Origin validation',
		);
	});

	it('does not validate Origin when BASE_URL is public (deployments and --tunnel)', async () => {
		const { app } = await createApp(testPack, { ...runtime, host: '127.0.0.1' });
		const res = await legacy(app, 'initialize', initialize, { origin: 'https://chatgpt.com' });
		expect(res.status).toBe(200);
	});
});

describe('/mcp CORS', () => {
	it('allows the 2026-07-28 standard headers in a preflight', async () => {
		const { app } = await createApp(testPack, runtime);
		const res = await app.fetch(
			new Request('https://example.test/mcp', {
				method: 'OPTIONS',
				headers: {
					origin: 'https://client.example',
					'access-control-request-method': 'POST',
					'access-control-request-headers': 'mcp-method, mcp-name, mcp-protocol-version',
				},
			}),
		);
		expect(res.status).toBeLessThan(300);
		const allowed = (res.headers.get('access-control-allow-headers') ?? '').toLowerCase().split(/\s*,\s*/);
		expect(allowed).toEqual(expect.arrayContaining(['mcp-method', 'mcp-name', 'mcp-protocol-version']));
	});
});
