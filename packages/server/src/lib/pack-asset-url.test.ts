import type { BrandPack, InventoryVehicle } from '@openautoforum/brand-pack';
import {
	InventoryGetListingOutputSchema,
	InventorySearchOutputSchema,
} from '@openautoforum/standards/vehicle/operations';
import { afterEach, describe, expect, it } from 'vitest';
import { activatePack, resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { testPack } from '../test-support/test-pack.js';
import { resolvePackAssetUrl } from './pack-asset-url.js';

const BASE_URL = 'https://assets-test.example.com';

const open: Awaited<ReturnType<typeof createTestClient>>[] = [];
afterEach(async () => {
	while (open.length) await open.pop()?.close();
	resetActivePack();
});

async function packWithAssetImages(): Promise<BrandPack> {
	const list: InventoryVehicle[] = ((await testPack.providers.inventory?.list()) ?? []).map((v, i) => ({
		...v,
		primaryImageHref: i === 0 ? '/pack-assets/kestrix.svg' : v.primaryImageHref,
		...(i === 0 && { imageHrefs: ['/pack-assets/kestrix.svg', 'https://images.example.com/inventory/side.jpg'] }),
	}));
	const catalog = testPack.providers.catalog;
	const versions = (await catalog?.versions()) ?? [];
	return {
		...testPack,
		providers: {
			...testPack.providers,
			inventory: { list: async () => list, findByKey: async (key) => list.find((v) => v.vehicleKey === key) },
			...(catalog && {
				catalog: {
					...catalog,
					imageUrls: async () => Object.fromEntries(versions.map((v) => [v.vehicleId, '/pack-assets/kestrix.svg'])),
				},
			}),
		},
	};
}

describe('resolvePackAssetUrl', () => {
	it('prefixes /pack-assets/ paths with the runtime baseUrl', () => {
		activatePack(testPack, { baseUrl: `${BASE_URL}/` });
		expect(resolvePackAssetUrl('/pack-assets/logo.svg')).toBe(`${BASE_URL}/pack-assets/logo.svg`);
	});

	it('passes absolute URLs and undefined through unchanged', () => {
		activatePack(testPack, { baseUrl: BASE_URL });
		expect(resolvePackAssetUrl('https://images.example.com/a.jpg')).toBe('https://images.example.com/a.jpg');
		expect(resolvePackAssetUrl(undefined)).toBeUndefined();
	});
});

describe('pack asset hrefs in tool output', () => {
	it('search_inventory returns absolute baseUrl pack-asset hrefs and leaves absolute URLs alone', async () => {
		const test = await createTestClient(await packWithAssetImages(), { baseUrl: BASE_URL });
		open.push(test);
		const result = await test.client.callTool({ name: 'search_inventory', arguments: {} });
		expect(result.isError).toBeFalsy();
		const data = InventorySearchOutputSchema.parse(result.structuredContent);
		const hrefs = data.results.map((v) => v.primaryImageHref);
		expect(hrefs).toContain(`${BASE_URL}/pack-assets/kestrix.svg`);
		expect(hrefs).toContain('https://images.example.com/inventory/2.jpg');
		for (const href of hrefs) expect(href).toMatch(/^https:\/\//);
	});

	it('get_inventory_listing resolves mediaHref', async () => {
		const pack = await packWithAssetImages();
		const [first] = (await pack.providers.inventory?.list()) ?? [];
		const test = await createTestClient(pack, { baseUrl: BASE_URL });
		open.push(test);
		const result = await test.client.callTool({
			name: 'get_inventory_listing',
			arguments: { vehicleKey: first.vehicleKey },
		});
		expect(result.isError).toBeFalsy();
		const data = InventoryGetListingOutputSchema.parse(result.structuredContent);
		const media = JSON.stringify(data);
		expect(media).toContain(`${BASE_URL}/pack-assets/kestrix.svg`);
		expect(media).toContain('https://images.example.com/inventory/side.jpg');
		expect(media).not.toMatch(/"\/pack-assets\//);
	});

	it('get_product_trims resolves comparison imageUrl', async () => {
		const test = await createTestClient(await packWithAssetImages(), { baseUrl: BASE_URL });
		open.push(test);
		const result = await test.client.callTool({
			name: 'get_product_trims',
			arguments: { make: 'Example Motors', model: 'Kestrix' },
		});
		expect(result.isError).toBeFalsy();
		const text = JSON.stringify(result.structuredContent);
		expect(text).toContain(`${BASE_URL}/pack-assets/kestrix.svg`);
		expect(text).not.toMatch(/"\/pack-assets\//);
	});
});
