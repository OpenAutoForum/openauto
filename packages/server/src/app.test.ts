import { type BrandPack, defineBrandPack } from '@openautoforum/brand-pack';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { resetActivePack } from './pack/active-pack.js';
import { testPack } from './test-support/test-pack.js';

const runtime = { baseUrl: 'https://example.test' };

afterEach(() => resetActivePack());

function withConfig(config: Record<string, unknown>, providers: Record<string, unknown> = {}) {
	return defineBrandPack({
		...testPack,
		config: { ...testPack.config, ...config },
		providers: { ...testPack.providers, ...providers },
	});
}

describe('createApp', () => {
	it('GET /health returns the pack id', async () => {
		const { app } = await createApp(testPack, runtime);
		const res = await app.request('/health');
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ status: 'ok', pack: 'testmotors' });
	});

	it('OAuth discovery issuer equals runtime.baseUrl exactly', async () => {
		const { app } = await createApp(testPack, runtime);
		const body = (await (await app.request('/.well-known/oauth-authorization-server')).json()) as {
			issuer: string;
			token_endpoint: string;
		};
		expect(body.issuer).toBe('https://example.test');
		expect(body.token_endpoint).toBe('https://example.test/token');
	});

	it('advertises only the OAuth scopes of the served capabilities', async () => {
		const scopesOf = async (pack: BrandPack) => {
			const { app } = await createApp(pack, runtime);
			const server = (await (await app.request('/.well-known/oauth-authorization-server')).json()) as {
				scopes_supported: string[];
			};
			const resource = (await (await app.request('/.well-known/oauth-protected-resource/mcp')).json()) as {
				scopes_supported: string[];
			};
			expect(resource.scopes_supported).toEqual(server.scopes_supported);
			resetActivePack();
			return server.scopes_supported;
		};
		expect(await scopesOf(testPack)).toEqual(['profile', 'vehicles', 'scheduling']);
		expect(await scopesOf(withConfig({ modules: ['inventory', 'productComparison'] }))).toEqual([
			'profile',
			'vehicles',
		]);
		expect(await scopesOf(withConfig({ modules: ['inventory'], ownedVehicles: false }))).toEqual(['profile']);
	});

	it('demoUsers come from providers.identity when set, else from customers', async () => {
		const fromCustomers = await createApp(testPack, runtime);
		expect(fromCustomers.demoUsers).toEqual([
			{ id: 'cust-test-001', email: 'taylor.morgan@example.com', displayName: 'Taylor Morgan' },
			{ id: 'cust-test-002', email: 'riley.quinn@example.com', displayName: 'Riley Quinn' },
		]);
		const identity = { demoUsers: async () => [{ id: 'u1', email: 'u1@example.com', displayName: 'U One' }] };
		const fromIdentity = await createApp(withConfig({}, { identity }), runtime);
		expect(fromIdentity.demoUsers).toEqual([{ id: 'u1', email: 'u1@example.com', displayName: 'U One' }]);
		const html = await (await fromIdentity.app.request('/authorize')).text();
		expect(html).toContain('u1@example.com');
		expect(html).not.toContain('taylor.morgan@example.com');
	});

	it('POST /mcp initialize answers application/json when jsonResponse is true', async () => {
		const { app } = await createApp(testPack, { ...runtime, jsonResponse: true });
		const res = await app.request('/mcp', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream',
				host: 'example.test',
			},
			body: JSON.stringify({
				jsonrpc: '2.0',
				id: 1,
				method: 'initialize',
				params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } },
			}),
		});
		expect(res.status).toBe(200);
		const type = res.headers.get('content-type') ?? '';
		expect(type.startsWith('application/json')).toBe(true);
		expect(type).not.toContain('text/event-stream');
		const body = (await res.json()) as { result: { serverInfo: { name: string } } };
		expect(body.result.serverInfo.name).toBe('testmotors-open-auto');
	});

	it('gzips /mcp JSON responses but leaves event streams uncompressed', async () => {
		const read = (jsonResponse: boolean) =>
			createApp(testPack, { ...runtime, jsonResponse }).then(({ app }) =>
				app.request('/mcp', {
					method: 'POST',
					headers: {
						'content-type': 'application/json',
						accept: 'application/json, text/event-stream',
						'accept-encoding': 'gzip',
						'mcp-protocol-version': '2025-06-18',
						host: 'example.test',
					},
					body: JSON.stringify({
						jsonrpc: '2.0',
						id: 1,
						method: 'resources/read',
						params: { uri: 'ui://widget/inventory-app.html' },
					}),
				}),
			);
		const json = await read(true);
		expect(json.status).toBe(200);
		expect(json.headers.get('content-encoding')).toBe('gzip');
		const body = (await new Response(json.body?.pipeThrough(new DecompressionStream('gzip'))).json()) as {
			result: { contents: { text: string }[] };
		};
		expect(body.result.contents[0].text).toContain('<div id="root"></div>');
		resetActivePack();
		const sse = await read(false);
		expect(sse.headers.get('content-type')).toContain('text/event-stream');
		expect(sse.headers.get('content-encoding')).toBeNull();
	});

	it('OAuth page shows notices.oauth in the request locale and omits it when absent', async () => {
		const notices = { oauth: { 'en-US': 'Notice <b>EN</b> & more', 'pt-BR': 'Aviso PT' } };
		const { app } = await createApp(withConfig({ notices }), runtime);
		const en = await (await app.request('/authorize?lang=en-US')).text();
		expect(en).toContain('Notice &lt;b&gt;EN&lt;/b&gt; &amp; more');
		expect(en).not.toContain('<b>EN</b>');
		expect(await (await app.request('/authorize?lang=pt-BR')).text()).toContain('Aviso PT');
		// es-MX is not provided: falls back to the pack default locale.
		expect(await (await app.request('/authorize?lang=es-MX')).text()).toContain('Notice &lt;b&gt;');

		resetActivePack();
		const plain = await createApp(testPack, runtime);
		const html = await (await plain.app.request('/authorize')).text();
		expect(html).not.toContain('Aviso PT');
		expect(html).not.toContain('<p>');
	});

	it('createApp rejects an invalid pack before serving', async () => {
		await expect(createApp({ apiVersion: 1 } as unknown as BrandPack, runtime)).rejects.toThrow();
		const broken = withConfig({}, { dealers: undefined, inventory: undefined });
		await expect(createApp(broken, runtime)).rejects.toThrow(/requires provider/);
	});

	it('serves widget assets and blocks traversal and missing files', async () => {
		const { app } = await createApp(testPack, runtime);
		expect((await app.request('/assets/definitely-missing.js')).status).toBe(404);
		expect((await app.request('/assets/..%2Fpackage.json')).status).not.toBe(200);
	});
});
