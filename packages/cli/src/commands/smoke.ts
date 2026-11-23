import { assert, CheckList, getJson, normalizeBaseUrl, type SmokeReport, sameOrigin, sameUrl } from '../lib/checks.js';
import { assertOffersModernProtocol, INITIALIZE_PARAMS, mcpClient } from '../lib/mcp-client.js';

export type { SmokeCheck, SmokeReport } from '../lib/checks.js';

const ASSET_PATTERN = /(?:src|href)="([^"]+\/assets\/[^"]+)"/g;
/** A module script with its bundle inline (no src): the server inlines built widgets into their resource. */
const INLINE_BUNDLE_PATTERN = /<script type="module">[^<]/;

/** Unauthenticated end-to-end checks against a running Open Auto server. */
export async function smoke(baseUrl: string): Promise<SmokeReport> {
	const list = new CheckList();
	const base = normalizeBaseUrl(baseUrl);

	const health = await list.run('health', async () => {
		const body = await getJson(`${base}/health`);
		assert(body.status === 'ok', `status is ${String(body.status)}`);
		return { value: body, detail: `pack ${String(body.pack)}` };
	});
	if (!health) return list.report();

	await list.run('oauth discovery', async () => {
		const body = await getJson(`${base}/.well-known/oauth-authorization-server`);
		assert(sameUrl(body.issuer, base), `issuer is ${String(body.issuer)}, expected ${base}`);
		assert(
			sameUrl(body.authorization_endpoint, `${base}/authorize`),
			'authorization_endpoint does not match the base URL',
		);
		assert(sameUrl(body.token_endpoint, `${base}/token`), 'token_endpoint does not match the base URL');
		return { value: body, detail: `issuer ${String(body.issuer)}` };
	});

	await list.run('protected resource metadata', async () => {
		const body = await getJson(`${base}/.well-known/oauth-protected-resource/mcp`);
		const servers = body.authorization_servers;
		assert(
			Array.isArray(servers) && servers.some((server) => sameUrl(server, base)),
			'authorization_servers does not include the base URL',
		);
		assert(
			sameUrl(body.resource, `${base}/mcp`),
			`resource is ${String(body.resource)}, expected ${base}/mcp (the MCP endpoint, RFC 9728)`,
		);
		return { value: body, detail: `resource ${String(body.resource)}` };
	});

	const rpc = mcpClient(base);
	const initialized = await list.run('mcp initialize', async () => {
		const { result } = await rpc('initialize', INITIALIZE_PARAMS);
		assert((result?.capabilities as { tools?: unknown } | undefined)?.tools, 'server does not advertise tools');
		const info = result?.serverInfo as { name?: string } | undefined;
		return { value: true, detail: info?.name };
	});
	if (!initialized) return list.report();

	await list.run('mcp 2026-07-28 discover', async () => {
		const versions = await assertOffersModernProtocol(base);
		return { value: true, detail: versions.join(', ') };
	});

	await list.run('transport errors keep their status', async () => {
		const response = await fetch(`${base}/mcp`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
			body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: INITIALIZE_PARAMS }),
			signal: AbortSignal.timeout(15_000),
		});
		await response.arrayBuffer();
		assert(
			response.status === 406,
			`POST /mcp with Accept: application/json returned HTTP ${response.status}, expected 406`,
		);
		return { value: true, detail: 'HTTP 406' };
	});

	await list.run('tools/list', async () => {
		const tools = (await rpc('tools/list')).result?.tools as unknown[] | undefined;
		assert(tools && tools.length > 0, 'no tools registered');
		return { value: tools, detail: `${tools.length} tools` };
	});

	const resources = await list.run('resources/list', async () => {
		const items = (await rpc('resources/list')).result?.resources as { uri: string }[] | undefined;
		assert(items && items.length > 0, 'no widget resources registered');
		return { value: items, detail: `${items.length} widgets` };
	});

	for (const resource of resources ?? []) {
		await list.run(`widget ${resource.uri}`, async () => {
			const contents = (await rpc('resources/read', { uri: resource.uri })).result?.contents as
				| { text?: string }[]
				| undefined;
			const html = contents?.[0]?.text;
			assert(html, 'resource has no HTML');
			const assets = [...html.matchAll(ASSET_PATTERN)].map((match) => match[1]);
			const inlined = INLINE_BUNDLE_PATTERN.test(html);
			assert(inlined || assets.length > 0, 'no widget bundle inlined or referenced');
			for (const asset of assets) {
				assert(sameOrigin(asset, base), `asset ${asset} is not served from ${base}`);
				const response = await fetch(asset, { signal: AbortSignal.timeout(15_000) });
				assert(response.status === 200, `asset ${new URL(asset).pathname} returned HTTP ${response.status}`);
				await response.arrayBuffer();
			}
			return { value: true, detail: inlined ? 'bundle inlined' : `${assets.length} assets` };
		});
	}

	return list.report();
}
