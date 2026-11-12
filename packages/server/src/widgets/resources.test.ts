import type { BrandPack } from '@openauto/brand-pack';
import { toBrowserConfig } from '@openauto/brand-pack';
import { afterEach, describe, expect, it } from 'vitest';
import { getPackConfig, resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { testPack } from '../test-support/test-pack.js';
import { buildWidgetConfig } from './config.js';
import { buildWidgetHtml } from './resources.js';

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

	it('references the widget JS bundle under the asset base URL', () => {
		const html = buildWidgetHtml('vehicle-list', 'https://cdn.example.com/widgets', minimalConfig);
		expect(html).toContain('src="https://cdn.example.com/widgets/assets/vehicle-list.js"');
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
