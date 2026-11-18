import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { RESOURCE_MIME_TYPE, registerAppResource } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/server';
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

interface InlineAsset {
	mtimeMs: number;
	text: string;
}

const inlineAssets = new Map<string, InlineAsset>();

/**
 * Contents of a built widget file, or undefined before the widgets are built. Cached per file and re-read when its
 * mtime changes, so a rebuild (pnpm dev) is picked up without a restart.
 */
function readWidgetAsset(file: string): string | undefined {
	const path = join(resolveWidgetAssetsDir(), file);
	let mtimeMs: number;
	try {
		mtimeMs = statSync(path).mtimeMs;
	} catch {
		return undefined;
	}
	const cached = inlineAssets.get(path);
	if (cached?.mtimeMs === mtimeMs) return cached.text;
	const text = readFileSync(path, 'utf8');
	inlineAssets.set(path, { mtimeMs, text });
	return text;
}

/** JSON for an inline <script>: `<` is escaped so no config string can close the tag. */
function serializeForScript(value: unknown): string {
	return JSON.stringify(value).replace(/</g, '\\u003c');
}

/**
 * Full HTML5 document for one widget. The widget's own bundle (scripts/build-widgets.mjs: one self-contained JS file
 * and one CSS file per widget) is inlined, so the host renders it without fetching anything from the server: through
 * a tunnel those fetches are slow enough on a cold cache to time the widget out. Before the widgets are built, the
 * document references the files under `<assetBaseUrl>/assets/` instead.
 * The config is serialized as `window.__OPEN_AUTO_CONFIG__` so the widget reads brand/theme data without a fetch.
 */
export function buildWidgetHtml(widgetName: string, assetBaseUrl: string, config: WidgetHtmlConfig): string {
	const css = readWidgetAsset(`${widgetName}.css`);
	const js = readWidgetAsset(`${widgetName}.js`);
	// `</` cannot appear raw inside <style>/<script>; `<\/` means the same in CSS and in JS strings and regexes.
	const style =
		css === undefined
			? `<link rel="stylesheet" href="${assetBaseUrl}/assets/${widgetName}.css">`
			: `<style>${css.replace(/<\/(style)/gi, '<\\/$1')}</style>`;
	const script =
		js === undefined
			? `<script type="module" src="${assetBaseUrl}/assets/${widgetName}.js"></script>`
			: `<script type="module">${js.replace(/<\/(script)/gi, '<\\/$1')}</script>`;

	return `<!DOCTYPE html>
<html lang="${normalizeLocale(config.locale ?? config.defaultLocale) ?? 'en-US'}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  ${style}
</head>
<body>
<div id="root"></div>
<script>window.__OPEN_AUTO_CONFIG__ = ${serializeForScript(config)};</script>
${script}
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
