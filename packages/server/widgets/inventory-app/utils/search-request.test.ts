import type { BrandPack } from '@openautoforum/brand-pack';
import { InventorySearchOutputSchema } from '@openautoforum/standards/vehicle/operations';
import { afterEach, describe, expect, it } from 'vitest';
import { resetActivePack } from '../../../src/pack/active-pack.js';
import { createTestClient } from '../../../src/test-support/harness.js';
import { testPack } from '../../../src/test-support/test-pack.js';
import { requireSearchPayload } from './extract.js';
import { normalizeSearchInput } from './normalizeSearch.js';
import { clearInventoryCriteria, updateSearchRequest } from './search-request.js';

describe('inventory filter round trips', () => {
	it('keeps a nationwide SUV search nationwide through Sample Auto and All makes', () => {
		const original = {
			bodyStyles: ['SUV'],
			maxPrice: 50_000,
			sortBy: 'PRICE_ASC',
		};
		const sampleAuto = updateSearchRequest(normalizeSearchInput(original).request, {
			make: 'Sample Auto',
		});
		expect(sampleAuto).toEqual({ ...original, makes: ['Sample Auto'] });
		expect(sampleAuto).not.toHaveProperty('maxDistance');
		expect(sampleAuto).not.toHaveProperty('latitude');
		const all = updateSearchRequest(normalizeSearchInput(sampleAuto).request, {
			make: '',
		});
		expect(all).toEqual(original);
		expect(original).not.toHaveProperty('makes');
	});

	it('preserves explicit large radii, distance units, multi-value criteria and price bounds', () => {
		const original = {
			latitude: 44.09,
			longitude: -121.29,
			maxDistance: 1500,
			distanceUnit: 'KILOMETERS',
			bodyStyles: ['SUV', 'CROSSOVER'],
			modelYears: ['2025', '2026'],
			minPrice: 20_000,
			maxPrice: 50_000,
			fuelTypes: ['ELECTRIC', 'GASOLINE'],
			productStates: ['NEW', 'USED'],
			sortBy: 'MODEL_YEAR',
			sortDirection: 'DESC',
		};
		expect(
			updateSearchRequest(normalizeSearchInput(original).request, {
				make: 'Northgate Motors',
			}),
		).toEqual({ ...original, makes: ['Northgate Motors'] });
	});

	it('does not create a radius for location-based searches without a distance cutoff', () => {
		const original = { postalCode: '97701', maxPrice: 50_000 };
		expect(updateSearchRequest(original, { make: 'Sample Auto' })).toEqual({
			...original,
			makes: ['Sample Auto'],
		});
	});

	it('distinguishes a genuine zero-result response from a failed call', () => {
		const empty = { results: [], totalResults: 0 };
		expect(requireSearchPayload({ structuredContent: empty }, 'Refresh failed')).toBe(empty);
		expect(() =>
			requireSearchPayload(
				{
					isError: true,
					content: [{ type: 'text', text: 'Server unavailable' }],
				},
				'Refresh failed',
			),
		).toThrow('Server unavailable');
		expect(() => requireSearchPayload({ content: [] }, 'Refresh failed')).toThrow('Refresh failed');
	});
});

afterEach(() => resetActivePack());

describe('inventory filter calls against the MCP server', () => {
	it('keeps matching vehicles through Sample Auto and All makes', async () => {
		const stock = (await testPack.providers.inventory?.list()) ?? [];
		const list = [...stock, { ...stock[0], vehicleKey: 'test-other-make', make: 'Sample Auto' }];
		const pack: BrandPack = {
			...testPack,
			config: { ...testPack.config, kind: 'retailer' },
			providers: {
				...testPack.providers,
				inventory: { list: async () => list, findByKey: async (key) => list.find((v) => v.vehicleKey === key) },
			},
		};
		const { client, close } = await createTestClient(pack);
		try {
			const initial = {
				bodyStyles: ['SUV'],
				maxPrice: 50_000,
				sortBy: 'PRICE_ASC',
			};
			const search = async (args: Parameters<typeof updateSearchRequest>[0]) => {
				const result = await client.callTool({
					name: 'search_inventory',
					arguments: args,
				});
				expect(result.isError).toBeFalsy();
				return InventorySearchOutputSchema.parse(result.structuredContent);
			};
			const original = await search(initial);
			expect(original.results.some((v) => v.make === 'Sample Auto')).toBe(true);
			const sampleAutoArgs = updateSearchRequest(initial, { make: 'Sample Auto' });
			const sampleAuto = await search(sampleAutoArgs);
			expect(sampleAuto.totalResults).toBeGreaterThan(0);
			expect(sampleAuto.results.every((v) => v.make === 'Sample Auto')).toBe(true);
			const restored = await search(updateSearchRequest(sampleAutoArgs, { make: '' }));
			expect(restored.totalResults).toBe(original.totalResults);
			expect(restored.results.map((v) => v.vehicleKey)).toEqual(original.results.map((v) => v.vehicleKey));
		} finally {
			await close();
		}
	});
});

describe('multi-select inventory refinement', () => {
	it('replaces only makes and preserves model, year, price and geographic scope', () => {
		const current = {
			makes: ['Example Motors'],
			models: ['Kestrix'],
			modelYears: ['2025'],
			minPrice: 15000,
			postalCode: '97701',
			maxDistance: 1500,
			sortBy: 'PRICE_ASC',
		};
		expect(updateSearchRequest(current, { makes: ['Example Motors', 'Northgate Motors'] })).toEqual({
			...current,
			makes: ['Example Motors', 'Northgate Motors'],
		});
		const cleared = updateSearchRequest(current, { makes: [] });
		expect(cleared).not.toHaveProperty('makes');
		expect(cleared).toMatchObject({
			models: ['Kestrix'],
			postalCode: '97701',
			maxDistance: 1500,
			minPrice: 15000,
		});
	});
	it('uses descending model year without losing other filters', () => {
		expect(
			updateSearchRequest({ bodyStyles: ['SUV'], maxPrice: 30000 }, { sort: 'MODEL_YEAR', sortDirection: 'DESC' }),
		).toEqual({
			bodyStyles: ['SUV'],
			maxPrice: 30000,
			sortBy: 'MODEL_YEAR',
			sortDirection: 'DESC',
		});
	});
});

it('clears inventory criteria while retaining explicit location and distance scope', () => {
	expect(
		clearInventoryCriteria({
			makes: ['Example Motors'],
			models: ['Kestrix'],
			minPrice: 15000,
			maxPrice: 50000,
			sortBy: 'PRICE_ASC',
			postalCode: '97701',
			maxDistance: 1500,
			distanceUnit: 'KILOMETERS',
		}),
	).toEqual({
		postalCode: '97701',
		maxDistance: 1500,
		distanceUnit: 'KILOMETERS',
	});
});
