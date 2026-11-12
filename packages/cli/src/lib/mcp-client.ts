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
	protocolVersion: '2025-03-26',
	capabilities: {},
	clientInfo: { name: 'openauto-cli-smoke', version: '1' },
};
