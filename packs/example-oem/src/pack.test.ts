import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadBrandPack } from '@openautoforum/brand-pack';
import { createApp } from '@openautoforum/server';
import { describe, expect, it } from 'vitest';
import { BRAND_NAME, MAKE } from './brand.js';
import pack from './index.js';

const customers = (await pack.providers.customers?.list()) ?? [];
const sellers = (await pack.providers.dealers?.inventorySellers()) ?? [];
const dealers = (await pack.providers.dealers?.serviceDealers()) ?? [];
const inventory = (await pack.providers.inventory?.list()) ?? [];

describe('example-oem pack', () => {
	it('passes loadBrandPack', () => {
		const loaded = loadBrandPack(pack);
		expect(loaded.config.name).toBe(BRAND_NAME);
		expect(loaded.modules).toEqual(['serviceScheduler', 'inventory', 'productComparison']);
		expect(loaded.assetsDir).toBeTruthy();
	});

	it('every vehicle.customerId exists in customers', async () => {
		const ids = new Set(customers.map((c) => c.id));
		let count = 0;
		for (const customer of customers) {
			for (const vehicle of (await pack.providers.customers?.vehiclesByCustomerId(customer.id)) ?? []) {
				expect(ids.has(vehicle.customerId ?? '')).toBe(true);
				count++;
			}
		}
		expect(count).toBeGreaterThanOrEqual(5);
		expect(customers.length).toBeGreaterThanOrEqual(4);
	});

	it('every customer vehicle and inventory VIN is 17 characters and unique', async () => {
		const owned = (
			await Promise.all(customers.map((c) => pack.providers.customers?.vehiclesByCustomerId(c.id)))
		).flat();
		const vins = [...owned.map((v) => v?.vin ?? ''), ...inventory.map((v) => v.vin)];
		for (const vin of vins) expect(vin).toHaveLength(17);
		expect(new Set(vins).size).toBe(vins.length);
	});

	it('every customer preferredDealerId exists among dealers', () => {
		const ids = new Set(dealers.map((d) => d.id));
		for (const customer of customers) expect(ids.has(customer.preferredDealerId ?? '')).toBe(true);
	});

	it('isServiceCompatible rejects combustion-only services for EVs only', async () => {
		const service = pack.providers.service;
		const ev = 'KM1V0000000000003';
		expect(await service?.isServiceCompatible('SVC-001', ev)).toBe(false);
		expect(await service?.isServiceCompatible('SVC-001', 'KM1S0000000000001')).toBe(true);
	});

	it('every inventory dealerId exists in sellers', () => {
		const ids = new Set(sellers.map((d) => d.id));
		expect(inventory.length).toBeGreaterThanOrEqual(12);
		expect(new Set(inventory.map((v) => v.model)).size).toBeGreaterThanOrEqual(3);
		for (const vehicle of inventory) expect(ids.has(vehicle.dealer?.dealerId ?? '')).toBe(true);
		for (const dealer of dealers) expect(dealer.id).toHaveLength(5);
		expect(dealers.length).toBeGreaterThanOrEqual(3);
		for (const vehicle of inventory) expect(vehicle.vin).toHaveLength(17);
	});

	it('every localized notice has en-US and pt-BR', () => {
		const notices = pack.config.notices ?? {};
		expect(notices.oauth).toBeDefined();
		expect(notices.widget).toBeDefined();
		for (const notice of Object.values(notices)) {
			expect(notice?.['en-US']).toBeTruthy();
			expect(notice?.['pt-BR']).toBeTruthy();
		}
	});

	it('no email domain other than example.com', async () => {
		const advisors = (await pack.providers.service?.advisors()) ?? [];
		const emails = [...customers.map((c) => c.email), ...dealers.map((d) => d.email), ...advisors.map((a) => a.email)];
		for (const email of emails) if (email) expect(email).toMatch(/@([a-z0-9-]+\.)*example\.com$/);
	});

	it('catalog has 4 models with versions and features in both locales', async () => {
		const catalog = pack.providers.catalog;
		const models = (await catalog?.models()) ?? [];
		const versions = (await catalog?.versions()) ?? [];
		expect(models.length).toBeGreaterThanOrEqual(4);
		for (const model of models) expect(versions.some((v) => v.model === model.model)).toBe(true);
		for (const locale of ['en-US', 'pt-BR']) {
			const features = (await catalog?.features(locale)) ?? {};
			for (const version of versions) {
				const categories = new Set((features[version.vehicleId] ?? []).map((f) => f.category));
				for (const category of ['Engine', 'Transmission', 'Fuel Economy', 'Safety & Driver Assist']) {
					expect(categories.has(category)).toBe(true);
				}
			}
		}
	});

	it('every referenced /pack-assets/ file exists in assets/', async () => {
		const assetsDir = pack.assetsDir ?? '';
		const imageUrls = Object.values((await pack.providers.catalog?.imageUrls()) ?? {});
		const refs = [
			pack.config.theme.logoUrl,
			...inventory.flatMap((v) => [v.primaryImageHref, ...(v.imageHrefs ?? [])]),
			...imageUrls,
		].filter((href): href is string => href?.startsWith('/pack-assets/') ?? false);
		expect(inventory.every((v) => v.primaryImageHref?.startsWith('/pack-assets/'))).toBe(true);
		expect(imageUrls.length).toBe(((await pack.providers.catalog?.versions()) ?? []).length);
		for (const ref of new Set(refs)) expect(existsSync(join(assetsDir, ref.slice('/pack-assets/'.length)))).toBe(true);
	});

	it('serves pack assets and returns absolute image URLs from search_inventory', async () => {
		const baseUrl = 'https://kestrel-demo.example.com';
		const { app } = await createApp(pack, { baseUrl, jsonResponse: true });
		expect((await app.request('/pack-assets/strata.svg')).status).toBe(200);
		const response = await app.request('/mcp', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream',
				host: 'kestrel-demo.example.com',
			},
			body: JSON.stringify({
				jsonrpc: '2.0',
				id: 1,
				method: 'tools/call',
				params: { name: 'search_inventory', arguments: {} },
			}),
		});
		const body = (await response.json()) as {
			result?: { structuredContent?: { results?: { primaryImageHref?: string }[] } };
		};
		const hrefs = body.result?.structuredContent?.results?.map((r) => r.primaryImageHref) ?? [];
		expect(hrefs.length).toBeGreaterThan(0);
		for (const href of hrefs) expect(href).toMatch(/^https:\/\/kestrel-demo\.example\.com\/pack-assets\/[a-z-]+\.svg$/);
	});

	it('serves search_inventory results through the server', async () => {
		const { app } = await createApp(pack, { baseUrl: 'http://localhost:3200', jsonResponse: true });
		const response = await app.request('/mcp', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream',
				host: 'kestrel-demo.example.com',
			},
			body: JSON.stringify({
				jsonrpc: '2.0',
				id: 1,
				method: 'tools/call',
				params: { name: 'search_inventory', arguments: {} },
			}),
		});
		const body = (await response.json()) as {
			result?: { isError?: boolean; structuredContent?: { totalResults?: number } };
		};
		expect(body.result?.isError).toBeFalsy();
		expect(body.result?.structuredContent?.totalResults).toBeGreaterThan(0);
		const text = JSON.stringify(body.result?.structuredContent);
		expect(text).toContain(MAKE);
		expect(text).toContain('Nimbus EV');
		expect(text).toContain('Strata');
	});
});
