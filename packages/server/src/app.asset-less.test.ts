import type { BrandPack, InventoryVehicle } from '@openautoforum/brand-pack';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { resetActivePack } from './pack/active-pack.js';
import { createTestClient } from './test-support/harness.js';
import { testPack } from './test-support/test-pack.js';

/** A pack with no assetsDir, no logo, no catalog images and no listing photos. */
function assetLessPack(): BrandPack {
	const { catalog, inventory } = testPack.providers;
	if (!catalog || !inventory) throw new Error('testPack needs catalog and inventory');
	const strip = ({ primaryImageHref: _p, imageHrefs: _i, ...vehicle }: InventoryVehicle): InventoryVehicle => vehicle;
	const { logoUrl: _logo, ...theme } = testPack.config.theme;
	return {
		...testPack,
		assetsDir: undefined,
		config: { ...testPack.config, theme },
		providers: {
			...testPack.providers,
			catalog: { ...catalog, imageUrls: async () => ({}) },
			inventory: {
				list: async () => (await inventory.list()).map(strip),
				findByKey: async (key) => {
					const vehicle = await inventory.findByKey(key);
					return vehicle && strip(vehicle);
				},
			},
		},
	};
}

const open: { close(): Promise<void> }[] = [];
afterEach(async () => {
	while (open.length) await open.pop()?.close();
	resetActivePack();
});

describe('asset-less pack', () => {
	it('serves every widget without pack asset references, with its bundle inlined or resolvable', async () => {
		const { app } = await createApp(assetLessPack(), { baseUrl: 'https://example.test' });
		const test = await createTestClient(assetLessPack(), { baseUrl: 'https://example.test' });
		open.push(test);
		const { resources } = await test.client.listResources();
		expect(resources.length).toBeGreaterThan(0);
		let assets = 0;
		for (const resource of resources) {
			const { contents } = await test.client.readResource({ uri: resource.uri });
			const html = String((contents[0] as { text?: string }).text);
			expect(html).not.toContain('/pack-assets/');
			expect(html).not.toContain('logoUrl');
			// Built widgets are inlined; references to /assets/ (widgets not built) must resolve.
			if (html.includes('<script type="module">')) assets++;
			for (const [, asset] of html.matchAll(/(?:src|href)="https:\/\/example\.test(\/assets\/[^"]+)"/g)) {
				expect((await app.fetch(new Request(`https://example.test${asset}`))).status, asset).toBe(200);
				assets++;
			}
		}
		expect(assets).toBeGreaterThan(0);
	});

	it('returns catalog and listing data without image URLs instead of placeholders', async () => {
		const test = await createTestClient(assetLessPack());
		open.push(test);
		const trims = await test.client.callTool({
			name: 'get_product_trims',
			arguments: { make: 'Example Motors', model: 'Kestrix' },
		});
		const trimList = (trims.structuredContent as { trims: { vehicleId: string; imageUrl?: string }[] }).trims;
		expect(trimList.length).toBeGreaterThan(1);
		for (const trim of trimList) expect(trim.imageUrl).toBeUndefined();

		const compared = await test.client.callTool({
			name: 'compare_products',
			arguments: { vehicleIds: trimList.slice(0, 2).map((trim) => trim.vehicleId) },
		});
		for (const vehicle of (compared.structuredContent as { vehicles: { imageUrl?: string }[] }).vehicles)
			expect(vehicle.imageUrl).toBeUndefined();

		const listing = await test.client.callTool({
			name: 'get_inventory_listing',
			arguments: { vehicleKey: 'test-inv-001' },
		});
		expect(listing.isError).toBeFalsy();
		expect((listing.structuredContent as { vehicleMedias?: unknown }).vehicleMedias).toBeUndefined();
	});
});
