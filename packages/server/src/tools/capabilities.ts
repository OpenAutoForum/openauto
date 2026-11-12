import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { GetSystemCapabilitiesOutputSchema } from '@openauto/standards/capabilities/operations';
import { z } from 'zod';
import { backendMessage } from '../lib/backend-i18n.js';
import { buildCapabilities } from '../lib/capabilities-data.js';
import { getEnabledModules, type OpenAutoModule } from '../lib/modules.js';
import { extractRequestContext } from '../lib/request-context.js';
import { noauthMeta } from '../lib/security-schemes.js';

export function registerCapabilitiesTool(
	server: McpServer,
	modules: readonly OpenAutoModule[] = getEnabledModules(),
): void {
	registerAppTool(
		server,
		'get_system_capabilities',
		{
			title: backendMessage('capabilities.title'),
			description: backendMessage('capabilities.description'),
			inputSchema: z.object({}),
			outputSchema: GetSystemCapabilitiesOutputSchema,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...noauthMeta()._meta,
				ui: { visibility: ['model'] as const },
				'openai/toolInvocation/invoking': backendMessage('capabilities.invoking'),
				'openai/toolInvocation/invoked': backendMessage('capabilities.invoked'),
			},
		},
		async (_args, extra) => {
			const { locale } = extractRequestContext(extra ?? {});
			return {
				content: [
					{
						type: 'text' as const,
						text: backendMessage('capabilities.loaded', locale),
					},
				],
				structuredContent: buildCapabilities(modules, locale),
			};
		},
	);
}
