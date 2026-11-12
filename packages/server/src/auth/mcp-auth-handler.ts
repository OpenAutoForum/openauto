/**
 * Per-Tool Auth Middleware for Hono
 *
 * Progressive auth (spec §1.12): anonymous users can call tools/list freely.
 * This middleware extracts and verifies Bearer tokens when present, setting
 * c.set("auth", authInfo) for tool handlers to consume via extra.authInfo.
 * All requests pass through regardless of auth state — enforcement happens
 * in each tool handler via `getUserId()` + `createAuthChallengeResponse()`,
 * which returns `_meta["mcp/www_authenticate"]` to trigger ChatGPT's
 * OAuth elicitation modal (spec §1.12).
 */

import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import type { MiddlewareHandler } from 'hono';
import { createLogger } from '../lib/logger.js';

const logger = createLogger('auth');

export type TokenVerifier = (token: string) => { userId: string; scopes: string[] } | null;

export interface PerToolAuthOptions {
	tokenVerifier: TokenVerifier;
}

export function perToolAuth({ tokenVerifier }: PerToolAuthOptions): MiddlewareHandler {
	return async (c, next) => {
		const authHeader = c.req.header('authorization');

		if (authHeader?.startsWith('Bearer ')) {
			const token = authHeader.slice(7);
			const claims = tokenVerifier(token);
			if (claims) {
				const authInfo: AuthInfo = {
					token,
					clientId: claims.userId,
					scopes: claims.scopes,
				};
				c.set('auth', authInfo);
				logger.debug({ userId: claims.userId, scopes: claims.scopes }, 'Token verified');
			} else {
				logger.debug('Bearer token present but invalid');
			}
		}

		await next();
	};
}
