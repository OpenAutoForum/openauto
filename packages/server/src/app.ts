/**
 * Open Auto HTTP app.
 *
 * Builds the Hono app for one brand pack:
 * - Mock OAuth endpoints (demo only)
 * - CORS for MCP hosts
 * - Per-tool auth middleware (progressive auth)
 * - Stateless MCP endpoint (MCP SDK v2 web-standard Streamable HTTP transport)
 * - Static asset serving for widget bundles (GET /assets/*) and pack assets (GET /pack-assets/*)
 * - Dev proxy to the widget UI dev server when runtime.devUiOrigin is set (HTTP only)
 */

import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/server';
import type { BrandPack, LoadedBrandPack } from '@openauto/brand-pack';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { type AuthEnv, perToolAuth } from './auth/mcp-auth-handler.js';
import { createLogger } from './lib/logger.js';
import { getEnabledModules, servedOAuthScopes } from './lib/modules.js';
import { extractTokenClaims, type MockUser, registerOAuthRoutes } from './mock-oauth.js';
import { activatePack, getActivePack, getPackConfig, getRuntime } from './pack/active-pack.js';
import type { RuntimeConfig } from './runtime.js';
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

	app.use(
		'*',
		cors({
			// In production, restrict origin to the MCP host domain.
			origin: '*',
			allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
			allowHeaders: ['Content-Type', 'Authorization', 'mcp-session-id', 'mcp-protocol-version', 'last-event-id'],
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

	const mcp = new Hono<AuthEnv>();
	mcp.use(perToolAuth({ tokenVerifier: extractTokenClaims }));
	mcp.all('/', async (c) => {
		try {
			// Quick Tunnels do not support SSE, so the CLI sets jsonResponse for --tunnel.
			const transport = new WebStandardStreamableHTTPServerTransport({
				sessionIdGenerator: undefined,
				enableJsonResponse: getRuntime().jsonResponse,
			});
			await createMcpServer().connect(transport);
			const res = await transport.handleRequest(c.req.raw, { authInfo: c.get('auth') });
			// Rejections (406/404/400...) come back as responses carrying a JSON-RPC error body that MCP clients use to
			// renegotiate; pass them through as-is and log them.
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
