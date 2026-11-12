import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { BrandPack } from '@openauto/brand-pack';
import { activatePack } from '../pack/active-pack.js';
import type { RuntimeConfig } from '../runtime.js';
import { createMcpServer } from '../server.js';

const DEFAULT_SCOPES = ['profile', 'vehicles', 'scheduling'];

export interface InMemoryClient {
	client: Client;
	signIn(customerId: string, scopes?: string[]): void;
	/** Calls tools anonymously again. */
	signOut(): void;
	close(): Promise<void>;
}

/**
 * Activates `pack`, connects an in-memory MCP client and returns it with a way to sign a customer in and out.
 * `createServer` defaults to the real `createMcpServer`.
 */
export async function createInMemoryClient(
	pack: BrandPack,
	runtime: Partial<RuntimeConfig> = {},
	createServer: () => McpServer = createMcpServer,
): Promise<InMemoryClient> {
	activatePack(pack, { baseUrl: 'http://localhost:3200', ...runtime });
	const server = createServer();
	const client = new Client({ name: 'test-client', version: '1' });
	const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
	await server.connect(serverTransport);
	const handler = serverTransport.onmessage;
	let userId: string | undefined;
	let grantedScopes = DEFAULT_SCOPES;
	serverTransport.onmessage = (message, extra) =>
		handler?.(message, {
			...extra,
			...(userId && {
				authInfo: {
					clientId: userId,
					token: 'demo-test',
					scopes: grantedScopes,
				},
			}),
		});
	await client.connect(clientTransport);
	return {
		client,
		signIn: (id: string, scopes: string[] = DEFAULT_SCOPES) => {
			userId = id;
			grantedScopes = scopes;
		},
		signOut: () => {
			userId = undefined;
			grantedScopes = DEFAULT_SCOPES;
		},
		close: async () => {
			await client.close();
			await server.close();
		},
	};
}
