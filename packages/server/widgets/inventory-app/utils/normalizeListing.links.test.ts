import { describe, expect, it } from 'vitest';
import { normalizeListingPayload } from './normalizeListing.js';

const options = {
	formatterOptions: {
		locale: 'en-US',
		currencyCode: 'USD',
		distanceUnit: 'mi' as const,
	},
};

describe('inventory listing links and snapshot disclosure', () => {
	it('keeps the specific vehicle link separate from the dealer website', () => {
		const detail = normalizeListingPayload(
			{
				vehicleKey: 'demo-kestrix',
				listingHref: 'https://dealer.example.com/shop/vehicle/87290432',
				dealer: { website: 'https://dealer.example.com/shop' },
				SYSTEM_CONSTRAINT: { inventoryIsLive: false },
			},
			options,
		);
		expect(detail?.listingUrl).toBe('https://dealer.example.com/shop/vehicle/87290432');
		expect(detail?.dealerUrl).toBe('https://dealer.example.com/shop');
		expect(detail?.isInventorySnapshot).toBe(true);
	});

	it('preserves legacy dealer-only links without adding a snapshot notice', () => {
		const detail = normalizeListingPayload(
			{
				vehicleKey: 'demo-q5',
				dealer: { website: 'https://dealer.example.com' },
			},
			options,
		);
		expect(detail?.listingUrl).toBeUndefined();
		expect(detail?.dealerUrl).toBe('https://dealer.example.com');
		expect(detail?.isInventorySnapshot).toBe(false);
	});
});
