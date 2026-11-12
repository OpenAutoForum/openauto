import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { RESOURCE_MIME_TYPE, registerAppResource } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { normalizeLocale } from '../lib/locale-config.js';
import { createLogger } from '../lib/logger.js';
import { getPackConfig, getRuntime } from '../pack/active-pack.js';
import { resolveWidgetAssetsDir } from './assets-dir.js';
import { buildWidgetConfig } from './config.js';
import { buildWidgetResourceMeta, getTemplateUri } from './meta.js';

const logger = createLogger('widgets');

interface WidgetHtmlConfig {
	locale?: string;
	defaultLocale?: string;
	[key: string]: unknown;
}

let cachedCssFile: string | undefined;

/**
 * The shared CSS bundle emitted by Vite (cssCodeSplit: false), or undefined before the widgets are built.
 * Cached once found; a miss is retried so a build finished after startup is still picked up.
 */
function findSharedCssFile(): string | undefined {
	if (cachedCssFile) return cachedCssFile;
	try {
		cachedCssFile = readdirSync(resolveWidgetAssetsDir()).find(
			(file) => file.endsWith('.css') && !file.startsWith('.'),
		);
	} catch {
		return undefined;
	}
	return cachedCssFile;
}

/** JSON for an inline <script>: `<` is escaped so no config string can close the tag. */
function serializeForScript(value: unknown): string {
	return JSON.stringify(value).replace(/</g, '\\u003c');
}

/**
 * Full HTML5 document that loads the widget's JS bundle and the shared CSS bundle from the asset server.
 * The config is serialized as `window.__OPEN_AUTO_CONFIG__` so the widget reads brand/theme data without a fetch.
 */
export function buildWidgetHtml(widgetName: string, assetBaseUrl: string, config: WidgetHtmlConfig): string {
	const cssFile = findSharedCssFile();
	const cssLink = cssFile ? `\n  <link rel="stylesheet" href="${assetBaseUrl}/assets/${cssFile}">` : '';

	return `<!DOCTYPE html>
<html lang="${normalizeLocale(config.locale ?? config.defaultLocale) ?? 'en-US'}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">${cssLink}
</head>
<body>
<div id="root"></div>
<script>window.__OPEN_AUTO_CONFIG__ = ${serializeForScript(config)};</script>
<script type="module" src="${assetBaseUrl}/assets/${widgetName}.js"></script>
</body>
</html>`;
}

export interface RegisterWidgetOptions {
	/** Override prefersBorder (default true). */
	prefersBorder?: boolean;
	/** Extra origins for CSP resourceDomains (e.g. the pack's image origins). */
	extraResourceDomains?: string[];
}

/** Registers one widget as an MCP App resource at `ui://widget/<name>.html`. */
export function registerWidgetResource(
	server: McpServer,
	widgetName: string,
	description: string,
	options: RegisterWidgetOptions = {},
): void {
	const assetBaseUrl = getRuntime().baseUrl.replace(/\/+$/, '');
	const jsAssetPath = join(resolveWidgetAssetsDir(), `${widgetName}.js`);
	if (!existsSync(jsAssetPath)) {
		logger.debug({ widgetName }, 'widget bundle not built yet; run the server build to produce dist/widget-ui');
	}

	const templateUri = getTemplateUri(widgetName);
	const resourceMeta = buildWidgetResourceMeta({
		assetBaseUrl,
		widgetDescription: description,
		prefersBorder: options.prefersBorder,
		extraResourceDomains: options.extraResourceDomains,
	});

	registerAppResource(server, widgetName, templateUri, { description }, async () => ({
		contents: [
			{
				uri: templateUri,
				mimeType: RESOURCE_MIME_TYPE,
				text: buildWidgetHtml(widgetName, assetBaseUrl, buildWidgetConfig(getPackConfig())),
				_meta: { ui: resourceMeta.ui, ...resourceMeta.openai },
			},
		],
	}));
}
