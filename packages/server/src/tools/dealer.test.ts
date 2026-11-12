import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import type { BrandPack } from '@openauto/brand-pack';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { testPack } from '../test-support/test-pack.js';
import { text } from '../test-support/tool-helpers.js';
import { geocodeCity, resolveDealerSearchOrigin } from './dealer.js';

const warnMock = vi.hoisted(() => vi.fn());

vi.mock('../lib/logger.js', () => ({
	createLogger: () => ({
		warn: warnMock,
		info: vi.fn(),
		debug: vi.fn(),
		error: vi.fn(),
	}),
}));

type DealerResult = {
	dealerName: string;
	distance?: { value: number; uom: string };
	country: string;
	city: string;
	contactDetails: string;
};
type StructuredResult = { dealers: DealerResult[]; count: number };

let closeClient: (() => Promise<void>) | undefined;

async function setup(dealerSearchScope?: string, pack?: BrandPack): Promise<Client> {
	const { client, close } = await createTestClient(pack, { dealerSearchScope });
	closeClient = close;
	return client;
}

async function search(client: Client, args: Record<string, unknown>, locale?: string) {
	const result = await client.callTool({
		name: 'search_dealers',
		arguments: args,
		...(locale && { _meta: { locale } }),
	});
	return { result, ...(result.structuredContent as StructuredResult) };
}

afterEach(async () => {
	await closeClient?.();
	closeClient = undefined;
	resetActivePack();
	warnMock.mockClear();
});

describe('search_dealers tool output', () => {
	it('returns dealers sorted by distance ascending with the nearest first for NYC coords', async () => {
		const client = await setup();
		const { dealers } = await search(client, { latitude: 40.7128, longitude: -74.006 });
		const distances = dealers.map((d) => d.distance?.value).filter((v): v is number => v !== undefined);
		expect(distances.length).toBeGreaterThan(0);
		for (let i = 1; i < distances.length; i++) expect(distances[i]).toBeGreaterThanOrEqual(distances[i - 1] ?? 0);
		expect(dealers[0]?.dealerName).toMatch(/springfield/i);
	});

	it('filters by postalCode returning exactly the matching dealer', async () => {
		const client = await setup();
		const { dealers, count } = await search(client, { postalCode: '10001' });
		expect(count).toBe(1);
		expect(dealers[0]?.dealerName).toMatch(/springfield/i);
	});

	it('uses a postal code the pack can locate as the search origin instead of an exact filter', async () => {
		const dealers = testPack.providers.dealers;
		if (!dealers) throw new Error('test pack has no dealers provider');
		const located: string[] = [];
		const pack: BrandPack = {
			...testPack,
			providers: {
				...testPack.providers,
				dealers: {
					...dealers,
					postalCodeLocation: async (postalCode) => {
						located.push(postalCode);
						return postalCode === '99999' ? { latitude: 40.7128, longitude: -74.006 } : undefined;
					},
				},
			},
		};
		const client = await setup('unlimited', pack);
		const near = await search(client, { postalCode: '99999' });
		expect(near.count).toBe((await dealers.serviceDealers()).length);
		expect(near.dealers[0]?.dealerName).toMatch(/springfield/i);
		expect(near.dealers[0]?.distance).toBeDefined();
		// An unknown postal code keeps the exact-match filter.
		const exact = await search(client, { postalCode: '10001' });
		expect(exact.count).toBe(1);
		// exactPostalCode is always an exact filter and is never located.
		expect((await search(client, { exactPostalCode: '99999' })).count).toBe(0);
		expect(located).toEqual(['99999', '10001']);
	});

	it('ranks from explicit coordinates when a locatable postal code is also given, without filtering on it', async () => {
		const dealers = testPack.providers.dealers;
		if (!dealers) throw new Error('test pack has no dealers provider');
		const pack: BrandPack = {
			...testPack,
			providers: {
				...testPack.providers,
				dealers: {
					...dealers,
					// Locates near Rivertown (San Francisco); the coordinates below are near Springfield (New York).
					postalCodeLocation: async (postalCode) =>
						postalCode === '99999' ? { latitude: 37.7749, longitude: -122.4194 } : undefined,
				},
			},
		};
		const client = await setup('unlimited', pack);
		const nyc = { latitude: 40.7128, longitude: -74.006 };
		expect((await search(client, { postalCode: '99999' })).dealers[0]?.dealerName).toMatch(/rivertown/i);
		const both = await search(client, { ...nyc, postalCode: '99999' });
		const coordsOnly = await search(client, nyc);
		expect(both.count).toBe((await dealers.serviceDealers()).length);
		expect(both.dealers[0]?.dealerName).toMatch(/springfield/i);
		expect(both.dealers.map((d) => [d.dealerName, d.distance])).toEqual(
			coordsOnly.dealers.map((d) => [d.dealerName, d.distance]),
		);
	});

	it('uses a city the pack can locate as the search origin before the built-in city table', async () => {
		const dealers = testPack.providers.dealers;
		if (!dealers) throw new Error('test pack has no dealers provider');
		const pack: BrandPack = {
			...testPack,
			providers: {
				...testPack.providers,
				dealers: {
					...dealers,
					cityLocation: async (city, state) =>
						city === 'Gotham' && state === 'NJ' ? { latitude: 40.7128, longitude: -74.006 } : undefined,
				},
			},
		};
		const client = await setup('unlimited', pack);
		const { result, dealers: found } = await search(client, { city: 'Gotham', state: 'NJ' });
		expect(found[0]?.dealerName).toMatch(/springfield/i);
		expect(found[0]?.distance).toBeDefined();
		expect(text(result)).not.toBe(text((await search(client, {})).result));
	});

	it('filters by name query case-insensitively', async () => {
		const client = await setup();
		const { dealers } = await search(client, { query: 'RIVERTOWN' });
		expect(dealers.length).toBeGreaterThan(0);
		for (const dealer of dealers) expect(dealer.dealerName.toLowerCase()).toContain('rivertown');
	});

	it('text content reflects the count of matched dealers', async () => {
		const client = await setup();
		const { result, count } = await search(client, { query: 'rivertown' });
		expect(text(result)).toBe(`Found ${count} dealer(s) matching this search.`);
	});

	it('resolves city/state to coordinates and returns dealers sorted by distance', async () => {
		const client = await setup();
		const { dealers } = await search(client, { city: 'New York', state: 'NY' });
		expect(dealers[0]?.dealerName).toMatch(/springfield/i);
		const distances = dealers.map((d) => d.distance?.value);
		expect(distances.every((d) => d !== undefined)).toBe(true);
		expect(distances).toEqual([...distances].sort((a, b) => (a ?? 0) - (b ?? 0)));
	});

	it('structuredContent includes SYSTEM_CONSTRAINT with onlyOfferFor entries', async () => {
		const client = await setup();
		const { result } = await search(client, {});
		const sc = result.structuredContent as { SYSTEM_CONSTRAINT: { onlyOfferFor: string[] } };
		expect(sc.SYSTEM_CONSTRAINT.onlyOfferFor).toContain('finding nearby service dealers');
		expect(sc.SYSTEM_CONSTRAINT.onlyOfferFor).toContain('dealer contact info');
	});

	it('is read-only, non-destructive, closed-world, and its description lists the pack supported cities', async () => {
		const client = await setup();
		const tool = (await client.listTools()).tools.find((t) => t.name === 'search_dealers');
		expect(tool?.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
		expect(tool?.description).toContain('Springfield; Rivertown');
	});
});

describe('dealer data from the active pack', () => {
	it('honors the explicit brand input when selecting dealers', async () => {
		const client = await setup();
		const { dealers } = await search(client, { brand: 'sample auto' });
		expect(dealers.map((d) => d.dealerName)).toEqual(['Northgate Sample Auto']);
	});

	it('returns dealer addresses and phone numbers from the pack data', async () => {
		const client = await setup();
		const { dealers } = await search(client, { query: 'northgate' });
		expect(dealers).toHaveLength(1);
		expect(dealers[0]).toMatchObject({ city: 'Northgate', country: 'CA', contactDetails: '+1-555-0130' });
	});
});

describe('dealer search scope from the runtime', () => {
	it('defaults to the 50mi cutoff when unset', async () => {
		const client = await setup();
		const { dealers } = await search(client, { city: 'New York', state: 'NY' });
		expect(dealers.length).toBeGreaterThan(0);
		for (const dealer of dealers) expect(dealer.distance?.value).toBeLessThanOrEqual(50);
	});

	it('falls back to the nearest dealers rather than returning none when no dealer is inside the default radius', async () => {
		const client = await setup();
		const { result, dealers, count } = await search(client, { city: 'Medford', state: 'OR' });
		expect(count).toBeGreaterThan(0);
		for (const dealer of dealers) expect(dealer.distance?.value).toBeGreaterThan(50);
		const distances = dealers.map((d) => d.distance?.value ?? 0);
		expect([...distances].sort((a, b) => a - b)).toEqual(distances);
		expect(text(result)).not.toContain('near you');
		expect(text(result)).toContain('nearest is');
	});

	it('honors an explicit maxDistance even when it matches no dealer, instead of falling back', async () => {
		const client = await setup();
		const { result, dealers, count } = await search(client, { city: 'Medford', state: 'OR', maxDistance: 25 });
		expect(count).toBe(0);
		expect(dealers).toHaveLength(0);
		expect(text(result)).not.toContain('near you');
	});

	it('returns dealers beyond 50mi when set to unlimited', async () => {
		const client = await setup('unlimited');
		const { dealers } = await search(client, { city: 'Medford', state: 'OR' });
		expect(dealers).toHaveLength(3);
		expect(Math.max(...dealers.map((d) => d.distance?.value ?? 0))).toBeGreaterThan(50);
	});

	it('excludes non-US dealers when set to country:us', async () => {
		const client = await setup('country:us');
		const { dealers } = await search(client, { city: 'Medford', state: 'OR' });
		expect(dealers).toHaveLength(2);
		for (const dealer of dealers) expect(dealer.country).toBe('US');
	});

	it('applies country:us when no location resolves at all', async () => {
		const client = await setup('country:us');
		const { dealers } = await search(client, {});
		expect(dealers).toHaveLength(2);
		for (const dealer of dealers) expect(dealer.country).toBe('US');
	});

	it('applies country:us when the city is unsupported and cannot be geocoded', async () => {
		const client = await setup('country:us');
		const { dealers } = await search(client, { city: 'Nowhereville', state: 'ZZ' });
		expect(dealers).toHaveLength(2);
		for (const dealer of dealers) expect(dealer.country).toBe('US');
	});

	it('warns instead of silently returning zero when a well-formed country code matches no dealer', async () => {
		const client = await setup('country:zz');
		const { count } = await search(client, { city: 'New York', state: 'NY' });
		expect(count).toBe(0);
		expect(warnMock).toHaveBeenCalledWith(
			expect.objectContaining({ countryCode: 'ZZ', availableCountries: expect.arrayContaining(['US', 'CA']) }),
			expect.stringContaining('matched no dealers'),
		);
	});
});

describe('locale-derived distance units', () => {
	const coords = { latitude: 40.7128, longitude: -74.006 };

	const kmPack: BrandPack = {
		...testPack,
		config: {
			...testPack.config,
			market: { ...testPack.config.market, distanceUnit: 'km', odometerUnit: 'km' },
		},
	};

	it('the pack market unit wins over the conversation locale', async () => {
		const miClient = await setup();
		for (const locale of ['es-ES', 'pt-BR', 'en-US']) {
			for (const dealer of (await search(miClient, coords, locale)).dealers) expect(dealer.distance?.uom).toBe('mi');
		}
		await closeClient?.();
		const kmClient = await setup(undefined, kmPack);
		for (const locale of ['es-ES', 'en-US']) {
			const { dealers } = await search(kmClient, coords, locale);
			expect(dealers.length).toBeGreaterThan(0);
			for (const dealer of dealers) expect(dealer.distance?.uom).toBe('km');
		}
	});

	it('an explicit distanceUnit overrides the locale and converts the value', async () => {
		const client = await setup();
		const mi = await search(client, coords, 'en-US');
		const km = await search(client, { ...coords, distanceUnit: 'km' }, 'en-US');
		expect(km.dealers[0]?.distance?.uom).toBe('km');
		expect((km.dealers[0]?.distance?.value ?? 0) / 1.60934).toBeCloseTo(mi.dealers[0]?.distance?.value ?? 0, 0);
	});
});

describe('origin helpers', () => {
	it('normalizes accents and case in city aliases', () => {
		expect(geocodeCity('New York', 'NY')).toEqual(geocodeCity('new york', 'ny'));
		expect(geocodeCity('Ciudad de México', 'CDMX')).toEqual(geocodeCity('Ciudad de Mexico', 'cdmx'));
		expect(geocodeCity('Nowhereville', 'ZZ')).toBeNull();
	});

	it('prefers explicit coordinates over city/state and leaves unknown origins unresolved', () => {
		expect(resolveDealerSearchOrigin({ latitude: 1, longitude: 2, city: 'New York', state: 'NY' })).toEqual({
			latitude: 1,
			longitude: 2,
		});
		expect(resolveDealerSearchOrigin({ city: 'New York', state: 'NY' })).not.toBeNull();
		expect(resolveDealerSearchOrigin({ city: 'Nowhereville' })).toBeNull();
	});
});
