/**
 * Standardized Error Handling for MCP Tool Handlers
 *
 * Provides consistent error response structures across all tools.
 * Matches spec §3.2 error codes.
 */

import { z } from 'zod';
import { getRuntime, hasActivePack } from '../pack/active-pack.js';
import { createLogger } from './logger.js';

const logger = createLogger('errors');

export const ERROR_CODES = {
	AUTHENTICATION_REQUIRED: 'authentication_required',
	UNAUTHORIZED: 'unauthorized',
	FETCH_FAILED: 'fetch_failed',
	LOOKUP_FAILED: 'lookup_failed',
	SEARCH_FAILED: 'search_failed',
	NOT_FOUND: 'not_found',
	VALIDATION_FAILED: 'validation_failed',
	UNSUPPORTED_LOCATION: 'unsupported_location',
	DUPLICATE_APPOINTMENT: 'duplicate_appointment',
	BOOKING_FAILED: 'booking_failed',
	UPDATE_FAILED: 'update_failed',
	CANCELLATION_FAILED: 'cancellation_failed',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export const ToolErrorResponseSchema = z.object({
	success: z.literal(false),
	error: z.string(),
	message: z.string(),
	context: z.record(z.string(), z.unknown()).optional(),
});

export type ToolErrorResponse = z.infer<typeof ToolErrorResponseSchema>;

export function createToolError(code: string, message: string, context?: Record<string, unknown>): ToolErrorResponse {
	logger.warn({ code, message, context }, 'tool error');
	return {
		success: false,
		error: code,
		message,
		...(context && { context }),
	};
}

/**
 * Creates a complete MCP error response with content array and isError flag.
 *
 * Intentionally content-only (no structuredContent) — these are for unexpected
 * errors that don't conform to any tool's outputSchema.
 */
export function createMCPErrorResponse(code: string, message: string, context?: Record<string, unknown>) {
	return {
		content: [
			{
				type: 'text' as const,
				text: JSON.stringify(createToolError(code, message, context)),
			},
		],
		isError: true,
	};
}

/**
 * Creates an MCP tool response that triggers ChatGPT's OAuth elicitation modal.
 *
 * Per the ChatGPT Apps SDK auth docs, the tool response must include
 * `_meta["mcp/www_authenticate"]` with a Bearer challenge pointing to
 * the protected resource metadata URL.
 *
 * This response is content-only with `isError: true` — no `structuredContent`.
 * Error responses bypass outputSchema validation in both the MCP SDK and
 * ChatGPT's ext-apps layer, so no schema alignment is needed.
 *
 * @see https://developers.openai.com/apps-sdk/build/auth#triggering-authentication-ui
 */
export function createAuthChallengeResponse() {
	const baseUrl = hasActivePack() ? getRuntime().baseUrl : 'http://localhost:3200';
	const resourceMetadataUrl = `${baseUrl}/.well-known/oauth-protected-resource`;

	return {
		content: [
			{
				type: 'text' as const,
				text: 'Authentication required: please log in to continue.',
			},
		],
		isError: true,
		_meta: {
			'mcp/www_authenticate': [
				`Bearer resource_metadata="${resourceMetadataUrl}", error="insufficient_scope", error_description="Login required to access this tool"`,
			],
		},
	};
}
