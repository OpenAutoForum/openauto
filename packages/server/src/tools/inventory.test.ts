import type { BrandPack, InventoryVehicle } from '@openautoforum/brand-pack';
import {
	InventoryGetListingOutputSchema,
	InventorySearchOutputSchema,
} from '@openautoforum/standards/vehicle/operations';
import { afterEach, describe, expect, it } from 'vitest';
import { resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { testPack } from '../test-support/test-pack.js';

type TestClient = Awaited<ReturnType<typeof createTestClient>>;

const open: TestClient[] = [];
afterEach(async () => {
	while (open.length) await open.pop()?.close();
	resetActivePack();
});

async function connect(pack: BrandPack = testPack, runtime = {}): Promise<TestClient> {
	const test = await createTestClient(pack, runtime);
	open.push(test);
	return test;
}

async function search(test: TestClient, args: Record<string, unknown> = {}) {
	const result = await test.client.callTool({ name: 'search_inventory', arguments: args });
	return { result, data: result.isError ? undefined : InventorySearchOutputSchema.parse(result.structuredContent) };
}

function withInventory(pack: BrandPack, list: InventoryVehicle[]): BrandPack {
	return {
		...pack,
		providers: {
			...pack.providers,
			inventory: { list: async () => list, findByKey: async (key) => list.find((v) => v.vehicleKey === key) },
		},
	};
}

function withConfig(pack: BrandPack, config: Partial<BrandPack['config']>): BrandPack {
	return { ...pack, config: { ...pack.config, ...config } };
}

async function baseInventory(): Promise<InventoryVehicle[]> {
	return (await testPack.providers.inventory?.list()) ?? [];
}

/** 40 vehicles across 2 sellers, 2 makes, mixed prices, for pagination and facet tests. */
async function bulkInventory(): Promise<InventoryVehicle[]> {
	const [template] = await baseInventory();
	return Array.from({ length: 40 }, (_, i) => {
		const n = i + 1;
		const value = 20000 + ((n * 7919) % 30000);
		return {
			...template,
			vehicleKey: `bulk-${String(n).padStart(3, '0')}`,
			vin: `BULKVIN${String(n).padStart(10, '0')}`,
			make: n % 4 === 0 ? 'Sample Auto' : 'Example Motors',
			model: n % 2 === 0 ? 'Kestrix' : 'Lumora One',
			modelYear: String(2022 + (n % 4)),
			price: { value, displayValue: `$${value}`, currencyCode: 'USD' },
			dealer: { dealerId: n % 2 === 0 ? 'TD001' : 'TD002', dealerName: 'Seller' },
		};
	});
}

describe('search_inventory', () => {
	it('returns structured results with available filters for a valid direct search', async () => {
		const test = await connect();
		const { result, data } = await search(test, { models: ['Kestrix'] });
		expect(result.isError).toBeFalsy();
		expect(result.structuredContent).not.toHaveProperty('presentation');
		expect(data?.totalResults).toBe(2);
		for (const vehicle of data?.results ?? []) expect(vehicle.model).toBe('Kestrix');
		const filters = data?.availableFilters;
		expect(filters?.scope).toBe('brand');
		expect(filters?.models).toEqual(['Kestrix', 'Lumora One']);
		expect(filters?.bodyStyles).toEqual(expect.arrayContaining(['SUV', 'SEDAN']));
		expect(filters?.fuelTypes).toContain('ELECTRIC');
		expect(filters?.productStates).toEqual(['NEW', 'USED']);
		expect(filters?.inventoryStatuses).toContain('ON_DEALER_LOT');
		expect(filters?.priceRange).toEqual({ min: 31500, max: 34500, currencyCode: 'USD' });
	});

	it('includes available filters in zero-result valid searches', async () => {
		const test = await connect();
		const { result, data } = await search(test, { models: ['Kestrix'], fuelTypes: ['ELECTRIC'] });
		expect(result.isError).toBeFalsy();
		expect(data?.totalResults).toBe(0);
		expect(data?.results).toEqual([]);
		expect(data?.availableFilters?.models).toContain('Kestrix');
		expect(data?.SYSTEM_CONSTRAINT).toMatchObject({ noResults: true, onlyRecommendBrand: true });
	});

	it('returns a retryable semantic error for invalid dynamic filters', async () => {
		const test = await connect();
		const { result } = await search(test, { models: ['Roadster X'], driveTrains: ['AWD'] });
		expect(result.isError).toBe(true);
		expect(result.structuredContent).toBeUndefined();
		const text = (result.content as { text: string }[])[0]?.text ?? '';
		expect(text).toContain('Correct equivalent filter spellings and retry search_inventory.');
		expect(text).toContain('ask before changing it');
		expect(text).toContain('Invalid Example Motors inventory filter values.');
		expect(text).toContain('models: Roadster X');
		expect(text).toContain('driveTrains: AWD');
		expect(text).toContain('models: Kestrix, Lumora One');
		expect(() => JSON.parse(text)).toThrow();
	});

	it('rejects an invalid makes value and lists the valid makes', async () => {
		const test = await connect();
		const { result } = await search(test, { makes: ['Novaline'] });
		expect(result.isError).toBe(true);
		const text = (result.content as { text: string }[])[0]?.text ?? '';
		expect(text).toContain('makes: Novaline');
		expect(text).toContain('makes: Example Motors');
	});

	it('preserves the snapshot limitation when a filter value is absent', async () => {
		const pack = withConfig(testPack, {
			inventorySnapshot: { asOf: '2026-01-15', listingHost: 'listings.example.com' },
		});
		const test = await connect(pack);
		const { result } = await search(test, { makes: ['NotInSnapshot'] });
		expect(result.isError).toBe(true);
		const text = (result.content as { text: string }[]).map((block) => block.text).join('\n');
		expect(text).toContain('demo snapshot captured 2026-01-15');
		expect(text).toContain('this sample only');
		expect(text).toContain('not live stock');
	});

	it('matches color filters by substring on color descriptions and marketing names', async () => {
		const [template] = await baseInventory();
		const pack = withInventory(testPack, [
			{ ...template, vehicleKey: 'c1', exteriorColor: { descColor: 'Black', marketingName: 'Midnight Black' } },
			{ ...template, vehicleKey: 'c2', exteriorColor: { descColor: 'Silver', marketingName: 'Lunar Silver' } },
		]);
		const test = await connect(pack);
		for (const color of ['Black', 'Midnight Black']) {
			const { data } = await search(test, { exteriorColors: [color] });
			expect(data?.results.map((r) => r.vehicleKey)).toEqual(['c1']);
			expect(data?.availableFilters?.exteriorColors).toContain('Midnight Black');
		}
		const { result } = await search(test, { exteriorColors: ['Green'] });
		expect(result.isError).toBe(true);
	});

	describe('pagination and make facets', () => {
		it('returns a bounded first page with explicit pagination metadata', async () => {
			const test = await connect(withInventory(testPack, await bulkInventory()));
			const { result, data } = await search(test);
			expect(data?.totalResults).toBe(40);
			expect(data?.results).toHaveLength(30);
			expect(result.structuredContent).toHaveProperty('pagination', {
				offset: 0,
				limit: 30,
				returned: 30,
				hasMore: true,
				nextOffset: 30,
			});
		});

		it.each(['PRICE_ASC', 'MODEL_YEAR', 'RELEVANCE'])(
			'paginates the entire %s result set without duplicates and resets after refinement',
			async (sortBy) => {
				const test = await connect(withInventory(testPack, await bulkInventory()));
				const first = (await search(test, { sortBy, limit: 7 })).data;
				if (!first) throw new Error('missing first page');
				const keys = first.results.map((item) => item.vehicleKey);
				let page = first;
				while (page.pagination?.hasMore) {
					const offset = page.pagination.nextOffset;
					const next = (await search(test, { sortBy, limit: 7, offset })).data;
					if (!next) throw new Error('missing page');
					page = next;
					expect(page.pagination?.offset).toBe(offset);
					expect(page.totalResults).toBe(first.totalResults);
					keys.push(...page.results.map((item) => item.vehicleKey));
				}
				expect(keys).toHaveLength(first.totalResults);
				expect(new Set(keys).size).toBe(keys.length);
				expect(page.pagination?.nextOffset).toBeUndefined();
				expect((await search(test, { sortBy, limit: 7 })).data?.results).toEqual(first.results);
				const firstModel = first.results[0]?.model;
				const refined = (await search(test, { sortBy, limit: 7, models: [firstModel] })).data;
				expect(refined?.pagination?.offset).toBe(0);
				expect(refined?.results.every((item) => item.model === firstModel)).toBe(true);
				const beyond = (await search(test, { offset: first.totalResults + 10, limit: 7 })).data;
				expect(beyond?.results).toEqual([]);
				expect(beyond?.pagination?.hasMore).toBe(false);
			},
		);

		it.each([{ offset: -1 }, { offset: 0.5 }, { limit: 0 }, { limit: 31 }])(
			'rejects invalid pagination input %j',
			async (args) => {
				const test = await connect();
				expect((await search(test, args)).result.isError).toBe(true);
			},
		);

		it('counts makes contextually and excludes its own make facet', async () => {
			const test = await connect(withInventory(testPack, await bulkInventory()));
			const all = (await search(test)).data;
			expect(all?.availableFilters?.makeCounts?.reduce((sum, item) => sum + item.count, 0)).toBe(all?.totalResults);
			const scope = { productStates: ['NEW'], maxPrice: 40000 };
			const everyMake = (await search(test, scope)).data;
			const oneMake = (await search(test, { ...scope, makes: ['Sample Auto'] })).data;
			expect(oneMake?.availableFilters?.makeCounts).toEqual(everyMake?.availableFilters?.makeCounts);
			expect(oneMake?.availableFilters?.makeCounts?.find((item) => item.make === 'Sample Auto')?.count).toBe(
				oneMake?.totalResults,
			);
			const empty = (await search(test, { maxPrice: 1 })).data;
			expect(empty?.totalResults).toBe(0);
			expect(empty?.availableFilters?.makeCounts?.every((item) => item.count === 0)).toBe(true);
		});
	});

	describe('location', () => {
		it('filters by the inventory seller location and reports distance in miles', async () => {
			const test = await connect();
			const seller = (await testPack.providers.dealers?.inventorySellers())?.[0];
			if (!seller) throw new Error('missing seller');
			const { data } = await search(test, {
				latitude: seller.location.latitude,
				longitude: seller.location.longitude,
				maxDistance: 10,
			});
			expect(data?.results.length).toBeGreaterThan(0);
			for (const vehicle of data?.results ?? []) {
				expect(vehicle.dealer?.city).toBe(seller.address.city);
				expect(vehicle.dealer?.distance?.uom).toBe('mi');
				expect(vehicle.dealer?.distance?.value).toBeLessThanOrEqual(10);
			}
		});

		it('reports kilometers and the market currency when the pack market is metric', async () => {
			const list = (await baseInventory()).map((v) => ({
				...v,
				price: v.price && { ...v.price, currencyCode: 'MXN' },
			}));
			const pack = withConfig(withInventory(testPack, list), {
				market: {
					country: 'MX',
					currency: 'MXN',
					distanceUnit: 'km',
					odometerUnit: 'km',
					timezone: 'America/Mexico_City',
				},
			});
			const test = await connect(pack, { locale: 'es-MX' });
			const seller = (await testPack.providers.dealers?.inventorySellers())?.[0];
			const { data } = await search(test, {
				latitude: seller?.location.latitude,
				longitude: seller?.location.longitude,
			});
			expect(data?.availableFilters?.priceRange.currencyCode).toBe('MXN');
			const distances = data?.results.flatMap((v) => (v.dealer?.distance ? [v.dealer.distance] : [])) ?? [];
			expect(distances.length).toBeGreaterThan(0);
			for (const distance of distances) expect(distance.uom).toBe('km');
		});
	});

	describe('price type', () => {
		it('labels new OEM stock MSRP and used stock retail', async () => {
			const test = await connect();
			const { data } = await search(test);
			const byKey = new Map(data?.results.map((r) => [r.vehicleKey, r.price?.prices?.[0]?.priceTypes]));
			expect(byKey.get('test-inv-001')).toEqual(['MSRP']);
			expect(byKey.get('test-inv-003')).toEqual(['RETAIL']);
		});

		it('labels every price LIST for a retailer pack', async () => {
			const test = await connect(withConfig(testPack, { kind: 'retailer' }));
			const { data } = await search(test);
			expect(data?.results.length).toBeGreaterThan(0);
			for (const vehicle of data?.results ?? []) expect(vehicle.price?.prices?.[0]?.priceTypes).toEqual(['LIST']);
		});

		it('honours an explicit policy.inventoryPriceType', async () => {
			const pack = withConfig(testPack, {
				policy: { ...testPack.config.policy, inventoryPriceType: 'RETAIL' },
			});
			const test = await connect(pack);
			const { data } = await search(test, { productStates: ['NEW'] });
			for (const vehicle of data?.results ?? []) expect(vehicle.price?.prices?.[0]?.priceTypes).toEqual(['RETAIL']);
		});
	});

	describe('highlights', () => {
		it('returns the same eligible highlights in search results and listing detail', async () => {
			const [template] = await baseInventory();
			const demoDeal = {
				code: 'GOOD_DEAL',
				label: 'Good deal',
				labelLocale: 'en-US',
				category: 'COMMERCIAL' as const,
				source: { kind: 'DEMO' as const, sourceId: 'test-demo' },
			};
			const list = [
				{ ...template, vehicleKey: 'h1', highlights: [demoDeal] },
				{ ...template, vehicleKey: 'h2', highlights: [] },
			];
			const pack = withConfig(withInventory(testPack, list), {
				inventoryHighlights: {
					enabled: true,
					version: 'test-v1',
					availabilityMode: 'EXCEPTIONS_ONLY',
					maxPrimaryHighlights: 1,
					maxSecondaryHighlights: 0,
					primaryOrder: ['GOOD_DEAL'],
					secondaryOrder: [],
					allowedSources: ['DEMO'],
				},
			});
			const test = await connect(pack);
			const { data } = await search(test);
			expect(data?.presentation).toMatchObject({ availabilityMode: 'EXCEPTIONS_ONLY', highlightsAreSimulated: true });
			expect(data?.results.find((r) => r.vehicleKey === 'h1')?.highlights).toEqual([demoDeal]);
			for (const vehicle of data?.results ?? []) {
				const listing = await test.client.callTool({
					name: 'get_inventory_listing',
					arguments: { vehicleKey: vehicle.vehicleKey },
				});
				expect(InventoryGetListingOutputSchema.parse(listing.structuredContent).highlights).toEqual(vehicle.highlights);
			}
		});
	});

	describe('policy.applyCatalogConstraintToInventory', () => {
		it('inventory search applies productCatalogConstraint only when applyCatalogConstraintToInventory is true', async () => {
			const withFlag = (apply: boolean): BrandPack =>
				withConfig(testPack, {
					policy: {
						...testPack.config.policy,
						productCatalogConstraint: { catalogIsInventory: false, demoCatalogMarker: 'catalog-constraint-applied' },
						applyCatalogConstraintToInventory: apply,
					},
				});

			const on = await connect(withFlag(true));
			const applied = (await search(on)).data;
			expect(applied?.SYSTEM_CONSTRAINT).toMatchObject({
				catalogIsInventory: false,
				demoCatalogMarker: 'catalog-constraint-applied',
				onlyRecommendBrand: true,
			});
			await on.close();
			open.pop();

			const off = await connect(withFlag(false));
			const plain = (await search(off)).data;
			expect(plain?.SYSTEM_CONSTRAINT).not.toHaveProperty('demoCatalogMarker');
			expect(plain?.SYSTEM_CONSTRAINT).not.toHaveProperty('catalogIsInventory');
			expect(plain?.SYSTEM_CONSTRAINT).toMatchObject({ onlyRecommendBrand: true });
		});
	});
});

describe('inventory tool registration', () => {
	it('registers search_inventory and get_inventory_listing, and not the removed get_inventory_filters', async () => {
		const test = await connect();
		const names = (await test.client.listTools()).tools.map((tool) => tool.name);
		expect(names).toContain('search_inventory');
		expect(names).toContain('get_inventory_listing');
		expect(names).not.toContain('get_inventory_filters');
	});

	it('registers no inventory tools when the inventory module is off', async () => {
		const test = await connect(withConfig(testPack, { modules: ['serviceScheduler', 'productComparison'] }));
		const names = (await test.client.listTools()).tools.map((tool) => tool.name);
		expect(names).not.toContain('search_inventory');
		expect(names).not.toContain('get_inventory_listing');
		expect(names).toContain('search_products');
	});
});
