/**
 * Request Context Utilities
 *
 * Helpers for extracting auth and locale context from the MCP tool handler context (SDK v2 `ctx`).
 */

import type { ServerContext } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { normalizeLocale, resolveLocale } from './locale-config.js';

export interface RequestContext {
	locale: import('./locale-shared.js').SupportedLocale;
}

export const DEFAULT_REQUEST_CONTEXT: RequestContext = {
	locale: 'en-US',
};

const AuthInfoSchema = z.object({
	clientId: z.string().optional(),
	token: z.string().optional(),
	scopes: z.array(z.string()).optional(),
});
type AuthInfo = z.infer<typeof AuthInfoSchema>;

/** The slice of the v2 handler context these helpers read: auth under `http.authInfo`, host metadata under `mcpReq._meta`. */
export type ToolRequestContext = Pick<ServerContext, 'http'> & { mcpReq: Pick<ServerContext['mcpReq'], '_meta'> };

function getAuthInfo(ctx: ToolRequestContext): AuthInfo | undefined {
	return AuthInfoSchema.safeParse(ctx.http?.authInfo).data;
}

const RequestMetaSchema = z.object({
	locale: z.string().optional(),
	'openai/locale': z.string().optional(),
	'openauto/conversationLocale': z.string().optional(),
});

/**
 * Extract the authenticated user ID from the tool handler context.
 *
 * Returns null if no auth context is present — callers must check
 * and return an auth challenge response (see `createAuthChallengeResponse`).
 */
export function getUserId(ctx: ToolRequestContext): string | null {
	return getAuthInfo(ctx)?.clientId ?? null;
}

export function hasScope(ctx: ToolRequestContext, scope: string): boolean {
	return getAuthInfo(ctx)?.scopes?.includes(scope) ?? false;
}

/**
 * Extract the Bearer token from the tool handler context.
 *
 * Returns undefined if no auth context is present.
 */
export function getToken(ctx: ToolRequestContext): string | undefined {
	return getAuthInfo(ctx)?.token;
}

/**
 * Extract the Bearer token and emit a warning if absent.
 */
export function getTokenOrWarn(
	ctx: ToolRequestContext,
	logger: { warn: (obj: Record<string, unknown>, msg: string) => void },
	userId: string,
): string | undefined {
	const token = getToken(ctx);
	if (!token) logger.warn({ userId }, 'No Bearer token in request context');
	return token;
}

/**
 * Extract RequestContext from the MCP tool handler's `ctx.mcpReq._meta`.
 */
export function extractRequestContext(ctx: ToolRequestContext): RequestContext {
	const meta = RequestMetaSchema.safeParse(ctx.mcpReq._meta).data;
	const hostLocale = normalizeLocale(meta?.locale) ?? normalizeLocale(meta?.['openai/locale']);
	return {
		locale: normalizeLocale(meta?.['openauto/conversationLocale']) ?? resolveLocale(hostLocale),
	};
}

/** Convenient scalar API for scheduler/provider mapping boundaries. */
export function resolveRequestLocale(
	ctx: ToolRequestContext = { mcpReq: {} },
): import('./locale-shared.js').SupportedLocale {
	return extractRequestContext(ctx).locale;
}

/** Carry the conversation language without mutating request metadata or shared state. */
export function withConversationLocale(ctx: ToolRequestContext, locale?: string): ToolRequestContext {
	const conversationLocale = normalizeLocale(locale);
	if (!conversationLocale) return ctx;
	return {
		http: ctx.http,
		mcpReq: { _meta: { ...ctx.mcpReq._meta, 'openauto/conversationLocale': conversationLocale } },
	};
}
