import { describe, expect, it } from 'vitest';
import { validPack } from './fixture.test-util.js';
import { loadBrandPack, toBrowserConfig } from './index.js';

const BROWSER_KEYS = [
	'defaultLocale',
	'homeDeliveryCountry',
	'id',
	'inventoryHighlights',
	'inventorySnapshot',
	'kind',
	'locales',
	'makes',
	'market',
	'name',
	'notices',
	'theme',
];

describe('toBrowserConfig', () => {
	it('returns only allowlisted keys and never policy or server', () => {
		const pack = validPack({
			homeDeliveryCountry: 'US',
			makes: ['Example'],
			inventorySnapshot: { asOf: '2026-01-01', listingHost: 'example.test' },
			inventoryHighlights: {
				enabled: true,
				version: 'v1',
				availabilityMode: 'ALWAYS',
				maxPrimaryHighlights: 1,
				maxSecondaryHighlights: 1,
				primaryOrder: [],
				secondaryOrder: [],
				allowedSources: ['DEMO'],
			} as never,
			server: { name: 'testmotors-open-auto', title: 'Example Motors Assistant', description: 'SENTINEL_SERVER_DESC' },
			policy: {
				applyCatalogConstraintToInventory: true,
				inventoryPriceType: 'LIST',
				productCatalogConstraint: { make: 'SENTINEL_CONSTRAINT' },
				instructions: { all: 'SENTINEL_INSTRUCTIONS' },
			},
		});
		const result = toBrowserConfig(loadBrandPack(pack).config);
		expect(Object.keys(result).sort()).toEqual(BROWSER_KEYS);
		expect(result.inventoryHighlights?.enabled).toBe(true);
		expect(result).not.toHaveProperty('policy');
		expect(result).not.toHaveProperty('server');
		const json = JSON.stringify(result);
		for (const sentinel of ['SENTINEL_CONSTRAINT', 'SENTINEL_INSTRUCTIONS', 'SENTINEL_SERVER_DESC']) {
			expect(json).not.toContain(sentinel);
		}
	});
});
