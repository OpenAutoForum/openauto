/**
 * Open Auto HTTP app.
 *
 * Builds the Hono app for one brand pack:
 * - Mock OAuth endpoints (demo only)
 * - CORS for MCP hosts
 * - Per-tool auth middleware (progressive auth)
 * - Stateless MCP endpoint serving protocol 2026-07-28 (createMcpHandler) and 2025-era clients (per-request
 *   web-standard Streamable HTTP transport), with Host and (local BASE_URL only) Origin validation against DNS
 *   rebinding
 * - Gzip responses (widget resources inline their bundle; event streams stay uncompressed)
 * - Static asset serving for built widget files (GET /assets/*) and pack assets (GET /pack-assets/*)
 * - Dev proxy to the widget UI dev server when runtime.devUiOrigin is set (HTTP only)
 */

import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { hostHeaderValidation, originValidation } from '@modelcontextprotocol/hono';
import {
	type AuthInfo,
	createMcpHandler,
	isLegacyRequest,
	localhostAllowedHostnames,
	WebStandardStreamableHTTPServerTransport,
} from '@modelcontextprotocol/server';
import type { BrandPack, LoadedBrandPack } from '@openautoforum/brand-pack';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { cors } from 'hono/cors';
import { type AuthEnv, perToolAuth } from './auth/mcp-auth-handler.js';
import { createLogger } from './lib/logger.js';
import { getEnabledModules, servedOAuthScopes } from './lib/modules.js';
import { extractTokenClaims, type MockUser, registerOAuthRoutes } from './mock-oauth.js';
import { activatePack, getActivePack, getPackConfig, getRuntime } from './pack/active-pack.js';
import type { ResolvedRuntimeConfig, RuntimeConfig } from './runtime.js';
import { createMcpServer } from './server.js';
import { resolveWidgetAssetsDir } from './widgets/assets-dir.js';

const logger = createLogger('app');

export interface CreatedApp {
	app: Hono;
	pack: LoadedBrandPack;
	demoUsers: MockUser[];
}

const CONTENT_TYPES: Record<string, string> = {
	'.js': 'application/javascript',
	'.css': 'text/css',
	'.html': 'text/html',
	'.json': 'application/json',
	'.svg': 'image/svg+xml',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.png': 'image/png',
	'.woff2': 'font/woff2',
	'.woff': 'font/woff',
};

const VITE_ROUTES = ['/@vite/*', '/src/*', '/node_modules/*', '/@react-refresh'];

const NOSNIFF = { 'X-Content-Type-Options': 'nosniff' };
const SVG_CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox";

/** Path-traversal guard: the resolved path must stay inside `rootDir`. */
async function serveStatic(rootDir: string, assetPath: string): Promise<Response> {
	const fullPath = resolve(rootDir, assetPath);
	if (!fullPath.startsWith(`${rootDir}${sep}`)) {
		logger.warn({ assetPath }, 'asset path traversal blocked');
		return new Response('Forbidden', { status: 403, headers: NOSNIFF });
	}
	if (!existsSync(fullPath) || !statSync(fullPath).isFile()) {
		logger.debug({ assetPath }, 'asset not found');
		return new Response('Not Found', { status: 404, headers: NOSNIFF });
	}
	const ext = extname(fullPath);
	return new Response(await readFile(fullPath), {
		headers: {
			...NOSNIFF,
			'Content-Type': CONTENT_TYPES[ext] ?? 'application/octet-stream',
			'Cache-Control': 'no-cache',
			'Access-Control-Allow-Origin': '*',
			// An SVG opened directly is a document: forbid scripts and other loads.
			...(ext === '.svg' && { 'Content-Security-Policy': SVG_CSP }),
		},
	});
}

function isLoopbackHost(hostname: string): boolean {
	const host = hostname.toLowerCase();
	return host === 'localhost' || host === '::1' || host === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(host);
}

/**
 * Hosts /mcp accepts in the Host header, or undefined to skip the check. Validation applies when the server is bound
 * to loopback or BASE_URL names a public host, and always admits the BASE_URL host (with --tunnel the CLI sets
 * BASE_URL to the tunnel URL, so that is the tunnel host). Bound beyond loopback with no known public host
 * (e.g. 0.0.0.0 on a LAN), any Host is accepted.
 */
function allowedMcpHosts({ baseUrl, host }: ResolvedRuntimeConfig): string[] | undefined {
	const baseHost = new URL(baseUrl).hostname;
	const loopbackBind = host !== undefined && isLoopbackHost(host);
	if (!loopbackBind && isLoopbackHost(baseHost)) return undefined;
	return [...new Set([...localhostAllowedHostnames(), baseHost])];
}

/** 2025-era requests: a fresh server per request over the stateless web-standard Streamable HTTP transport. */
async function serveLegacy(request: Request, authInfo: AuthInfo | undefined): Promise<Response> {
	// Quick Tunnels do not support SSE, so the CLI sets jsonResponse for --tunnel.
	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: getRuntime().jsonResponse,
	});
	await createMcpServer().connect(transport);
	return transport.handleRequest(request, { authInfo });
}

async function resolveDemoUsers(pack: LoadedBrandPack): Promise<MockUser[]> {
	const { identity, customers } = pack.providers;
	if (identity) return identity.demoUsers();
	if (!customers) return [];
	return (await customers.list()).map((customer) => ({
		id: customer.id,
		email: customer.email,
		displayName: `${customer.firstName} ${customer.lastName}`,
	}));
}

/** Validates and activates the pack (throwing on an invalid one), then builds the HTTP app. */
export async function createApp(pack: BrandPack, runtime: RuntimeConfig): Promise<CreatedApp> {
	const loaded = activatePack(pack, runtime);
	const config = getPackConfig();
	const { baseUrl, devUiOrigin } = getRuntime();
	const demoUsers = await resolveDemoUsers(loaded);
	const widgetAssetsDir = resolveWidgetAssetsDir();

	const app = new Hono();

	app.use('*', async (c, next) => {
		const start = Date.now();
		await next();
		logger.debug({ method: c.req.method, path: c.req.path, status: c.res.status, ms: Date.now() - start }, 'request');
	});

	// Widget resources inline their bundle (~1.4 MB for inventory-app); gzip keeps that small on the wire, notably
	// between the server and a tunnel's edge. Server-sent event streams are left uncompressed.
	app.use('*', compress());

	app.use(
		'*',
		cors({
			// In production, restrict origin to the MCP host domain.
			origin: '*',
			allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
			allowHeaders: [
				'Content-Type',
				'Authorization',
				'mcp-session-id',
				'mcp-protocol-version',
				'mcp-method',
				'mcp-name',
				'last-event-id',
			],
			exposeHeaders: ['mcp-session-id'],
		}),
	);

	registerOAuthRoutes(app, {
		baseUrl,
		mockUsers: demoUsers,
		scopes: servedOAuthScopes(getEnabledModules(), config.ownedVehicles),
	});

	app.get('/health', (c) => c.json({ status: 'ok', pack: config.id }));

	// In dev mode, proxy the widget UI dev server's module-graph requests (HTTP only; the CLI owns WebSocket upgrades).
	if (devUiOrigin) {
		for (const pattern of VITE_ROUTES) {
			app.all(pattern, async (c) => {
				const requestUrl = new URL(c.req.url);
				const proxied = await fetch(`${devUiOrigin}${requestUrl.pathname}${requestUrl.search}`, {
					method: c.req.method,
					headers: c.req.raw.headers,
					body: c.req.method !== 'GET' && c.req.method !== 'HEAD' ? c.req.raw.body : undefined,
				});
				return new Response(proxied.body, { status: proxied.status, headers: proxied.headers });
			});
		}
	}

	// Serve pre-built widget JS/CSS bundles and the active pack's own assets.
	app.get('/assets/*', (c) => serveStatic(widgetAssetsDir, c.req.path.replace(/^\/assets\//, '')));
	app.get('/pack-assets/*', (c) => {
		const { assetsDir } = getActivePack();
		if (!assetsDir) return new Response('Not Found', { status: 404, headers: NOSNIFF });
		return serveStatic(resolve(assetsDir), c.req.path.replace(/^\/pack-assets\//, ''));
	});

	// 2026-07-28 requests (per-request _meta envelope). Legacy traffic is routed below instead of the handler's built-in
	// stateless fallback, which cannot answer JSON-only (needed for --tunnel).
	const modern = createMcpHandler(createMcpServer, {
		legacy: 'reject',
		responseMode: getRuntime().jsonResponse ? 'json' : 'auto',
	});
	const allowedHosts = allowedMcpHosts(getRuntime());

	const mcp = new Hono<AuthEnv>();
	if (allowedHosts) {
		const validateHost = hostHeaderValidation(allowedHosts);
		mcp.use(async (c, next) => {
			let passed = false;
			const res = await validateHost(c, async () => {
				passed = true;
				await next();
			});
			if (!passed) {
				logger.warn({ host: c.req.header('host'), allowedHosts }, 'MCP request rejected by Host validation');
			}
			return res;
		});
	}
	// Origin validation against DNS rebinding, independent of CORS. Only a loopback BASE_URL is exposed to it (a page
	// rebinding a public name cannot reach this server). Public and --tunnel deployments skip it: MCP hosts call them
	// from their own backends with Origins we cannot list, and the bearer token guards those. No Origin header passes.
	if (isLoopbackHost(new URL(getRuntime().baseUrl).hostname)) {
		const validateOrigin = originValidation(localhostAllowedHostnames());
		mcp.use(async (c, next) => {
			let passed = false;
			const res = await validateOrigin(c, async () => {
				passed = true;
				await next();
			});
			if (!passed) logger.warn({ origin: c.req.header('origin') }, 'MCP request rejected by Origin validation');
			return res;
		});
	}
	mcp.use(perToolAuth({ tokenVerifier: extractTokenClaims }));
	mcp.all('/', async (c) => {
		try {
			const authInfo = c.get('auth');
			const res = (await isLegacyRequest(c.req.raw))
				? await serveLegacy(c.req.raw, authInfo)
				: await modern.fetch(c.req.raw, { authInfo });
			// Rejections (406/400 with -32022...) come back as responses carrying a JSON-RPC error body that MCP clients
			// use to renegotiate; pass them through as-is and log them.
			if (res.status >= 400) {
				logger.warn(
					{
						status: res.status,
						accept: c.req.header('accept'),
						mcpProtocolVersion: c.req.header('mcp-protocol-version'),
					},
					'MCP transport rejected request',
				);
			}
			return res;
		} catch (err) {
			logger.error({ err, method: c.req.method }, 'MCP handler error');
			return c.json({ error: 'Internal server error' }, 500);
		}
	});
	app.route('/mcp', mcp);

	return { app, pack: loaded, demoUsers };
}
