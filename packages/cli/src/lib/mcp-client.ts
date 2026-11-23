import { assert } from './checks.js';

export interface JsonRpcResponse {
	id?: number;
	result?: Record<string, unknown> & { isError?: boolean; _meta?: Record<string, unknown> };
	error?: { code: number; message: string };
}

/** Minimal JSON-RPC client for the stateless MCP endpoint; accepts JSON or SSE responses. */
export function mcpClient(baseUrl: string, token?: string) {
	let id = 0;
	return async function rpc(method: string, params: Record<string, unknown> = {}): Promise<JsonRpcResponse> {
		const requestId = ++id;
		const response = await fetch(`${baseUrl}/mcp`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Accept: 'application/json, text/event-stream',
				...(token && { Authorization: `Bearer ${token}` }),
			},
			body: JSON.stringify({ jsonrpc: '2.0', id: requestId, method, params }),
			signal: AbortSignal.timeout(30_000),
		});
		assert(response.status === 200, `MCP ${method} returned HTTP ${response.status}`);
		const text = await response.text();
		const body: JsonRpcResponse | undefined = response.headers.get('content-type')?.includes('text/event-stream')
			? text
					.split('\n')
					.filter((line) => line.startsWith('data: '))
					.map((line) => JSON.parse(line.slice(6)) as JsonRpcResponse)
					.find((entry) => entry.id === requestId)
			: (JSON.parse(text) as JsonRpcResponse);
		assert(body, `MCP ${method} returned no response`);
		assert(!body.error, `MCP ${method} failed: ${body.error?.message}`);
		return body;
	};
}

export const INITIALIZE_PARAMS = {
	protocolVersion: '2025-11-25',
	capabilities: {},
	clientInfo: { name: 'openauto-cli-smoke', version: '1' },
};

export const MODERN_PROTOCOL_VERSION = '2026-07-28';

/** A 2026-07-28 `server/discover` request: the per-request `_meta` envelope replaces the initialize handshake. */
export const DISCOVER_REQUEST = {
	jsonrpc: '2.0',
	id: 1,
	method: 'server/discover',
	params: {
		_meta: {
			'io.modelcontextprotocol/protocolVersion': MODERN_PROTOCOL_VERSION,
			'io.modelcontextprotocol/clientInfo': { name: 'openauto-cli-smoke', version: '1' },
			'io.modelcontextprotocol/clientCapabilities': {},
		},
	},
};

/** Asserts the server lists protocol 2026-07-28 in its `server/discover` result. */
export async function assertOffersModernProtocol(baseUrl: string, token?: string): Promise<string[]> {
	const response = await fetch(`${baseUrl}/mcp`, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			Accept: 'application/json, text/event-stream',
			'mcp-protocol-version': MODERN_PROTOCOL_VERSION,
			'mcp-method': DISCOVER_REQUEST.method,
			...(token && { Authorization: `Bearer ${token}` }),
		},
		body: JSON.stringify(DISCOVER_REQUEST),
		signal: AbortSignal.timeout(30_000),
	});
	const text = await response.text();
	let message: JsonRpcResponse | undefined;
	let notJson = false;
	try {
		message = response.headers.get('content-type')?.includes('text/event-stream')
			? text
					.split('\n')
					.filter((line) => line.startsWith('data: '))
					.map((line) => JSON.parse(line.slice(6)) as JsonRpcResponse)
					.find((entry) => entry.id === DISCOVER_REQUEST.id)
			: (JSON.parse(text) as JsonRpcResponse);
	} catch {
		notJson = true;
	}
	const versions = message?.result?.supportedVersions;
	const offered = Array.isArray(versions) ? versions.map(String) : [];
	if (!offered.includes(MODERN_PROTOCOL_VERSION)) {
		const reason = message?.error?.message ?? (notJson ? 'response is not JSON' : undefined);
		const detail = [`HTTP ${response.status}`, reason].filter(Boolean).join(': ');
		throw new Error(
			`MCP server does not offer protocol ${MODERN_PROTOCOL_VERSION} (server/discover returned ${detail})`,
		);
	}
	return offered;
}
