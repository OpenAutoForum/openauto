import type { OpenAutoModule } from '@openautoforum/brand-pack';
import type { DealerSearchScope } from './lib/dealer-search-scope.js';

/** Deployment settings supplied by the host application or CLI; never read from the environment elsewhere. */
export interface RuntimeConfig {
	baseUrl: string;
	/** Module ids as an array, or a comma-separated string (as in OPEN_AUTO_MODULES). Defaults to the pack's modules. */
	modules?: OpenAutoModule[] | string;
	/** Forces the conversation locale (OPEN_AUTO_LOCALE). */
	locale?: string;
	dealerSearchScope?: string;
	jsonResponse?: boolean;
	devUiOrigin?: string;
	/** Address the HTTP server binds to (e.g. 127.0.0.1, 0.0.0.0); decides whether /mcp validates the Host header. */
	host?: string;
	/** Secret for the mock OAuth tokens. Demo only; defaults to a fixed public value. */
	jwtSecret?: string;
}

export interface ResolvedRuntimeConfig {
	baseUrl: string;
	modules: OpenAutoModule[];
	locale?: string;
	dealerSearchScope: DealerSearchScope;
	jsonResponse: boolean;
	devUiOrigin?: string;
	host?: string;
	jwtSecret: string;
}

export const DEFAULT_JWT_SECRET = 'mock-jwt-secret-for-demo-only';

/** The single place (with the CLI and the logger's LOG_LEVEL) that reads environment variables. */
export function runtimeConfigFromEnv(env: NodeJS.ProcessEnv = process.env): RuntimeConfig {
	// Empty strings count as unset.
	const get = (name: string): string | undefined => env[name] || undefined;
	const modules = get('OPEN_AUTO_MODULES');
	const locale = get('OPEN_AUTO_LOCALE');
	const dealerSearchScope = get('DEALER_SEARCH_SCOPE');
	const jwtSecret = get('JWT_SECRET');
	return {
		baseUrl: get('BASE_URL') ?? `http://localhost:${get('PORT') ?? '3200'}`,
		...(modules !== undefined && { modules }),
		...(locale && { locale }),
		...(dealerSearchScope !== undefined && { dealerSearchScope }),
		...(env.OPEN_AUTO_JSON_RESPONSE === '1' && { jsonResponse: true }),
		...(jwtSecret && { jwtSecret }),
	};
}
