/**
 * Request Context Utilities
 *
 * Helpers for extracting auth and locale context from MCP tool handler extras.
 */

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

function getAuthInfo(extra: Record<string, unknown>): AuthInfo | undefined {
	return AuthInfoSchema.safeParse(extra.authInfo).data;
}

const RequestMetaSchema = z.object({
	locale: z.string().optional(),
	'openai/locale': z.string().optional(),
	'openauto/conversationLocale': z.string().optional(),
});

/**
 * Extract the authenticated user ID from tool handler extra.
 *
 * Returns null if no auth context is present — callers must check
 * and return an auth challenge response (see `createAuthChallengeResponse`).
 */
export function getUserId(extra: Record<string, unknown>): string | null {
	return getAuthInfo(extra)?.clientId ?? null;
}

export function hasScope(extra: Record<string, unknown>, scope: string): boolean {
	return getAuthInfo(extra)?.scopes?.includes(scope) ?? false;
}

/**
 * Extract the Bearer token from tool handler extra.
 *
 * Returns undefined if no auth context is present.
 */
export function getToken(extra: Record<string, unknown>): string | undefined {
	return getAuthInfo(extra)?.token;
}

/**
 * Extract the Bearer token and emit a warning if absent.
 */
export function getTokenOrWarn(
	extra: Record<string, unknown>,
	logger: { warn: (obj: Record<string, unknown>, msg: string) => void },
	userId: string,
): string | undefined {
	const token = getToken(extra);
	if (!token) logger.warn({ userId }, 'No Bearer token in extra');
	return token;
}

/**
 * Extract RequestContext from MCP tool handler's extra._meta.
 */
export function extractRequestContext(extra: Record<string, unknown>): RequestContext {
	const meta = RequestMetaSchema.safeParse(extra._meta).data;
	const hostLocale = normalizeLocale(meta?.locale) ?? normalizeLocale(meta?.['openai/locale']);
	return {
		locale: normalizeLocale(meta?.['openauto/conversationLocale']) ?? resolveLocale(hostLocale),
	};
}

/** Convenient scalar API for scheduler/provider mapping boundaries. */
export function resolveRequestLocale(
	extra: Record<string, unknown> = {},
): import('./locale-shared.js').SupportedLocale {
	return extractRequestContext(extra).locale;
}

/** Carry the conversation language without mutating request metadata or shared state. */
export function withConversationLocale(extra: Record<string, unknown>, locale?: string): Record<string, unknown> {
	const conversationLocale = normalizeLocale(locale);
	if (!conversationLocale) return extra;
	const meta = extra._meta && typeof extra._meta === 'object' ? extra._meta : {};
	return {
		...extra,
		_meta: { ...meta, 'openauto/conversationLocale': conversationLocale },
	};
}
