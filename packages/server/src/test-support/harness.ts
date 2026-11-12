import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { BrandPack } from '@openauto/brand-pack';
import { createInMemoryClient, type InMemoryClient } from '../conformance/client.js';
import type { RuntimeConfig } from '../runtime.js';
import { testPack } from './test-pack.js';

/** {@link createInMemoryClient} defaulting to the internal test pack. Test-only; not part of the published build. */
export function createTestClient(
	pack: BrandPack = testPack,
	runtime: Partial<RuntimeConfig> = {},
	createServer?: () => McpServer,
): Promise<InMemoryClient> {
	return createInMemoryClient(pack, runtime, createServer);
}
