/**
 * Security Scheme Helpers for MCP Tool Registration
 *
 * These helpers provide a single migration point for when the SDK adds native
 * `securitySchemes` support (at which point, move from `_meta` to top-level).
 *
 * @see https://developers.openai.com/apps-sdk/build/auth#triggering-authentication-ui
 * @see Design spec §1.12 — Per-tool auth metadata (Layer 1)
 */

type SecurityScheme = { type: 'oauth2'; scopes: string[] } | { type: 'noauth' };

export function oauth2Meta(scopes: string[]): {
	_meta: { securitySchemes: SecurityScheme[] };
} {
	return {
		_meta: { securitySchemes: [{ type: 'oauth2' as const, scopes }] },
	};
}

export function noauthMeta(): {
	_meta: { securitySchemes: SecurityScheme[] };
} {
	return {
		_meta: { securitySchemes: [{ type: 'noauth' as const }] },
	};
}
