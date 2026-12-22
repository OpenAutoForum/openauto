import type { BrandPack } from '@openautoforum/brand-pack';
import { toBrowserConfig } from '@openautoforum/brand-pack';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { getPackConfig, resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { testPack } from '../test-support/test-pack.js';
import { buildWidgetConfig } from './config.js';
import { buildWidgetHtml } from './resources.js';

const assetsDir = vi.hoisted(() => ({ path: '' }));
vi.mock('./assets-dir.js', () => ({ resolveWidgetAssetsDir: () => assetsDir.path }));
assetsDir.path = mkdtempSync(join(tmpdir(), 'widget-ui-'));
afterAll(() => rmSync(assetsDir.path, { recursive: true, force: true }));

function writeBuilt(file: string, text: string, mtime?: Date) {
	mkdirSync(assetsDir.path, { recursive: true });
	writeFileSync(join(assetsDir.path, file), text);
	if (mtime) utimesSync(join(assetsDir.path, file), mtime, mtime);
}

const BASE_URL = 'https://widgets-test.example.com';
const SENTINEL = 'SENTINEL-POLICY-7f3a';
const IMAGE_ORIGINS = ['https://cdn-one.example.com', 'https://cdn-two.example.com'];

const minimalConfig = {
	brand: { id: 'sample', name: 'Sample Brand', theme: { css: { light: {}, dark: {} } } },
	locale: 'en-US',
};

const open: Awaited<ReturnType<typeof createTestClient>>[] = [];
afterEach(async () => {
	while (open.length) await open.pop()?.close();
	resetActivePack();
});

function sentinelPack(): BrandPack {
	return {
		...testPack,
		config: {
			...testPack.config,
			imageOrigins: IMAGE_ORIGINS,
			policy: {
				...testPack.config.policy,
				productCatalogConstraint: { inventoryNotice: `${SENTINEL}-catalog` },
				instructions: {
					all: `${SENTINEL}-all`,
					inventory: `${SENTINEL}-inventory`,
					serviceScheduler: `${SENTINEL}-scheduler`,
					productComparison: `${SENTINEL}-comparison`,
				},
			},
			server: { ...testPack.config.server, description: `${SENTINEL}-server` },
		},
	};
}

async function connect(pack: BrandPack = sentinelPack()) {
	const test = await createTestClient(pack, { baseUrl: BASE_URL });
	open.push(test);
	return test;
}

async function readAllWidgets(test: Awaited<ReturnType<typeof createTestClient>>) {
	const { resources } = await test.client.listResources();
	return Promise.all(
		resources.map(async (resource) => {
			const { contents } = await test.client.readResource({ uri: resource.uri });
			return { resource, content: contents[0] as { text: string; _meta: Record<string, unknown> } };
		}),
	);
}

describe('buildWidgetHtml', () => {
	it('produces an HTML5 document with a root div', () => {
		const html = buildWidgetHtml('hello', 'https://example.com', minimalConfig);
		expect(html).toMatch(/^<!DOCTYPE html>/i);
		expect(html).toContain('<div id="root"></div>');
	});

	it('references the widget bundle under the asset base URL before the widgets are built', () => {
		const html = buildWidgetHtml('not-built', 'https://cdn.example.com/widgets', minimalConfig);
		expect(html).toContain('<script type="module" src="https://cdn.example.com/widgets/assets/not-built.js"></script>');
		expect(html).toContain('<link rel="stylesheet" href="https://cdn.example.com/widgets/assets/not-built.css">');
	});

	it('inlines the built widget JS and CSS so the host fetches nothing to render', () => {
		writeBuilt('inline-widget.js', 'console.log("inline-widget");');
		writeBuilt('inline-widget.css', '.inline-widget{color:red}');
		const html = buildWidgetHtml('inline-widget', 'https://cdn.example.com/widgets', minimalConfig);
		expect(html).toContain('<script type="module">console.log("inline-widget");</script>');
		expect(html).toContain('<style>.inline-widget{color:red}</style>');
		expect(html).not.toContain('/assets/');
	});

	it('escapes closing tags inside the inlined bundle', () => {
		writeBuilt('closing-tags.js', 'const a = "</script><script>alert(1)</SCRIPT>";');
		writeBuilt('closing-tags.css', '.x::after{content:"</style>"}');
		const html = buildWidgetHtml('closing-tags', 'https://example.com', minimalConfig);
		expect(html).toContain('const a = "<\\/script><script>alert(1)<\\/SCRIPT>";');
		expect(html).toContain('.x::after{content:"<\\/style>"}');
		expect(html.match(/<\/script>/g)).toHaveLength(2);
		expect(html.match(/<\/style>/g)).toHaveLength(1);
	});

	it('picks up a rebuilt bundle without a restart', () => {
		writeBuilt('rebuilt.js', 'console.log(1);', new Date(1_000_000));
		expect(buildWidgetHtml('rebuilt', 'https://example.com', minimalConfig)).toContain('console.log(1);');
		writeBuilt('rebuilt.js', 'console.log(2);', new Date(2_000_000));
		expect(buildWidgetHtml('rebuilt', 'https://example.com', minimalConfig)).toContain('console.log(2);');
	});

	it('injects window.__OPEN_AUTO_CONFIG__ before the module script', () => {
		const html = buildWidgetHtml('hello', 'https://example.com', minimalConfig);
		const configScript = `<script>window.__OPEN_AUTO_CONFIG__ = ${JSON.stringify(minimalConfig)};</script>`;
		expect(html).toContain(configScript);
		expect(html.indexOf(configScript)).toBeLessThan(html.indexOf('<script type="module"'));
	});

	it('escapes "<" so config strings cannot close the script tag', () => {
		const html = buildWidgetHtml('hello', 'https://example.com', {
			...minimalConfig,
			brand: { ...minimalConfig.brand, name: '</script><script>alert(1)</script>' },
		});
		expect(html).not.toContain('</script><script>alert(1)');
	});
});

describe('buildWidgetConfig', () => {
	it('sends only the browser allowlist from toBrowserConfig', async () => {
		await connect();
		const config = getPackConfig();
		const widgetConfig = buildWidgetConfig(config);
		expect(Object.keys(widgetConfig.brand).sort()).toEqual(Object.keys(toBrowserConfig(config)).sort());
		expect(widgetConfig.brand).not.toHaveProperty('policy');
		expect(widgetConfig.brand).not.toHaveProperty('server');
		expect(widgetConfig.defaultLocale).toBe('en-US');
		expect(widgetConfig.market.currency).toBe('USD');
		expect(widgetConfig).not.toHaveProperty('locale');
	});

	it('forwards a forced runtime locale and resolves a /pack-assets/ logo against baseUrl', async () => {
		const pack = sentinelPack();
		await createTestClient(
			{ ...pack, config: { ...pack.config, theme: { ...pack.config.theme, logoUrl: '/pack-assets/logo.svg' } } },
			{ baseUrl: BASE_URL, locale: 'pt-BR' },
		).then((test) => open.push(test));
		const widgetConfig = buildWidgetConfig(getPackConfig());
		expect(widgetConfig.locale).toBe('pt-BR');
		expect(widgetConfig.brand.theme.logoUrl).toBe(`${BASE_URL}/pack-assets/logo.svg`);
	});
});

describe('widget resources', () => {
	it('widget resource HTML contains no policy text, instructions or customer emails', async () => {
		const test = await connect();
		const widgets = await readAllWidgets(test);
		expect(widgets.map((w) => w.resource.uri).sort()).toEqual(
			[
				'booking-wizard',
				'cancellation-wizard',
				'dealer-list',
				'inventory-app',
				'product-comparison',
				'service-list',
				'update-wizard',
				'vehicle-list',
			].map((name) => `ui://widget/${name}.html`),
		);
		const emails = ((await testPack.providers.customers?.list()) ?? []).map((c) => c.email);
		expect(emails.length).toBeGreaterThan(0);
		for (const { resource, content } of widgets) {
			const serialized = JSON.stringify({ resource, content });
			expect(serialized).toContain('__OPEN_AUTO_CONFIG__');
			expect(serialized).not.toContain(SENTINEL);
			expect(serialized).not.toContain('TEST-POLICY');
			expect(serialized).not.toContain('catalogIsInventory');
			for (const email of emails) expect(serialized).not.toContain(email);
		}
	});

	it('widget CSP resourceDomains include config.imageOrigins and nothing hard-coded', async () => {
		const test = await connect();
		const widgets = await readAllWidgets(test);
		expect(widgets).toHaveLength(8);
		const origin = new URL(BASE_URL).origin;
		for (const { resource, content } of widgets) {
			const ui = content._meta.ui as { csp: { resourceDomains: string[] } };
			const openaiCsp = content._meta['openai/widgetCSP'] as { resource_domains: string[] };
			const expected = /inventory-app|product-comparison/.test(resource.uri) ? [origin, ...IMAGE_ORIGINS] : [origin];
			expect(ui.csp.resourceDomains).toEqual(expected);
			expect(openaiCsp.resource_domains).toEqual(expected);
		}
	});

	it('normalizes image origins with a path to origin-only CSP sources', async () => {
		const pack = sentinelPack();
		const test = await connect({
			...pack,
			config: {
				...pack.config,
				imageOrigins: ['https://cdn-one.example.com/vehicles/2025/', 'https://cdn-one.example.com'],
			},
		});
		const widget = (await readAllWidgets(test)).find((w) => w.resource.uri === 'ui://widget/inventory-app.html');
		const ui = widget?.content._meta.ui as { csp: { resourceDomains: string[] } };
		expect(ui.csp.resourceDomains).toEqual([new URL(BASE_URL).origin, 'https://cdn-one.example.com']);
	});

	it('registers only the widgets for the enabled modules', async () => {
		const inventory = await createTestClient(sentinelPack(), { baseUrl: BASE_URL, modules: 'inventory' });
		open.push(inventory);
		expect((await inventory.client.listResources()).resources.map((r) => r.uri).sort()).toEqual([
			'ui://widget/dealer-list.html',
			'ui://widget/inventory-app.html',
			'ui://widget/vehicle-list.html',
		]);
		const comparison = await createTestClient(sentinelPack(), { baseUrl: BASE_URL, modules: 'productComparison' });
		open.push(comparison);
		expect((await comparison.client.listResources()).resources.map((r) => r.uri)).toEqual([
			'ui://widget/product-comparison.html',
		]);
	});

	it('dealer-list widget resource is registered at ui://widget/dealer-list.html with a do-not-repeat description', async () => {
		const test = await connect(testPack);
		const { resources } = await test.client.listResources();
		const widget = resources.find((r) => r.uri === 'ui://widget/dealer-list.html');
		expect(widget).toBeDefined();
		expect(widget?.description).toMatch(/do not list or repeat/i);
	});

	it('every tool widget template URI resolves to a registered resource', async () => {
		const test = await connect(testPack);
		const { tools } = await test.client.listTools();
		const { resources } = await test.client.listResources();
		const uris = new Set(resources.map((r) => r.uri));
		const templates = tools
			.map((tool) => (tool._meta?.ui as { resourceUri?: string } | undefined)?.resourceUri)
			.filter((uri): uri is string => Boolean(uri));
		expect(templates.length).toBeGreaterThan(0);
		for (const uri of templates) expect(uris.has(uri)).toBe(true);
	});
});
