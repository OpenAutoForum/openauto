import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { resetActivePack } from './pack/active-pack.js';
import { testPack } from './test-support/test-pack.js';

const runtime = { baseUrl: 'https://example.test' };
const initialize = {
	jsonrpc: '2.0',
	id: 1,
	method: 'initialize',
	params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } },
};
const bothAccept = 'application/json, text/event-stream';

afterEach(() => resetActivePack());

async function post(runtimeOverrides: Record<string, unknown>, headers: Record<string, string>, body: unknown) {
	const { app } = await createApp(testPack, { ...runtime, ...runtimeOverrides });
	return app.fetch(
		new Request('https://example.test/mcp', {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...headers },
			body: JSON.stringify(body),
		}),
	);
}

describe('/mcp transport rejections keep their status', () => {
	it('returns 406 with a JSON-RPC error when Accept lacks text/event-stream', async () => {
		const res = await post({}, { accept: 'application/json' }, initialize);
		expect(res.status).toBe(406);
		const body = (await res.json()) as { error: { code: number; message: string } };
		expect(typeof body.error.code).toBe('number');
		expect(body.error.message).toContain('text/event-stream');
	});

	it('returns 404 with a JSON-RPC error for an unsupported mcp-protocol-version', async () => {
		const res = await post(
			{},
			{ accept: bothAccept, 'mcp-protocol-version': '1999-01-01' },
			{ jsonrpc: '2.0', id: 2, method: 'tools/list' },
		);
		expect(res.status).toBe(404);
		const body = (await res.json()) as { error: { code: number } };
		expect(typeof body.error.code).toBe('number');
	});

	it.each([
		['without jsonResponse', {}],
		['with jsonResponse', { jsonResponse: true }],
	])('still answers initialize with 200 %s', async (_label, overrides) => {
		const res = await post(overrides, { accept: bothAccept }, initialize);
		expect(res.status).toBe(200);
		await res.body?.cancel();
	});
});
