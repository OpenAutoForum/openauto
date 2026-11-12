/**
 * MCP Server: creates an McpServer for the active brand pack with all tools registered.
 *
 * app.ts handles the HTTP transport; this module handles McpServer creation and tool registration.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { buildInstructions } from './instructions.js';
import { createLogger } from './lib/logger.js';
import { getEnabledModules } from './lib/modules.js';
import { getPackConfig } from './pack/active-pack.js';
import { registerAllTools } from './tools/index.js';
import { registerAllWidgets } from './widgets/index.js';

const logger = createLogger('server');

// Zod v4's toJSONSchema emits "id" inside $defs entries (valid draft-7) but
// AJV v8 (bundled in MCP SDK client) rejects "id" with a hard error. Strip it
// from the listTools response so local tooling (sunpeak inspect, etc.) works.
// $ref resolution is unaffected: it uses the dictionary key, not "id".
function stripBareId(obj: unknown): unknown {
	if (!obj || typeof obj !== 'object') return obj;
	if (Array.isArray(obj)) return obj.map(stripBareId);
	const { id: _, ...rest } = obj as Record<string, unknown>;
	return Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, stripBareId(v)]));
}

function patchListToolsHandler(server: McpServer): void {
	// Wrap the underlying protocol's tools/list handler so it strips bare "id" from definitions/$defs.
	const proto = server.server as unknown as {
		_requestHandlers: Map<string, (req: unknown, extra: unknown) => unknown>;
	};
	const existing = proto._requestHandlers.get('tools/list');
	if (!existing) return;

	proto._requestHandlers.set('tools/list', async (req, extra) => {
		const result = (await existing(req, extra)) as {
			tools?: Array<{
				inputSchema?: Record<string, unknown>;
				outputSchema?: Record<string, unknown>;
			}>;
		};
		if (!result?.tools) return result;
		for (const tool of result.tools) {
			for (const schema of [tool.inputSchema, tool.outputSchema]) {
				if (!schema) continue;
				if (schema.definitions) schema.definitions = stripBareId(schema.definitions) as Record<string, unknown>;
				if (schema.$defs) schema.$defs = stripBareId(schema.$defs) as Record<string, unknown>;
			}
		}
		return result;
	});
}

/** Builds a fresh McpServer from the active pack (call per request: the HTTP endpoint is stateless). */
export function createMcpServer(): McpServer {
	const config = getPackConfig();
	const modules = getEnabledModules();
	const server = new McpServer(
		{
			name: config.server.name,
			version: '0.1.0',
			title: config.server.title,
			description: config.server.description,
			...(config.server.websiteUrl && { websiteUrl: config.server.websiteUrl }),
			...(config.server.icons && { icons: config.server.icons }),
		},
		{
			instructions: buildInstructions(config, modules),
			capabilities: {
				tools: { listChanged: false },
				logging: {},
				resources: { listChanged: false },
			},
		},
	);

	registerAllTools(server, modules);
	registerAllWidgets(server, modules);
	patchListToolsHandler(server);

	logger.debug({ pack: config.id }, 'McpServer created');

	return server;
}
