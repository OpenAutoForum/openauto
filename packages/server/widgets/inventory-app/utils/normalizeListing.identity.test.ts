import { describe, expect, it } from 'vitest';
import { normalizeListingPayload } from './normalizeListing.js';

const options = {
	formatterOptions: {
		locale: 'pt-BR',
		currencyCode: 'BRL',
		distanceUnit: 'km' as const,
	},
};

describe('listing model year identity', () => {
	it.each(['2027', 2027])('preserves canonical model year %s', (modelYear) => {
		expect(normalizeListingPayload({ vehicleKey: 'demo-kestrix', modelYear }, options)?.modelYear).toBe(2027);
	});
	it('supports a canonical string in vehicleIdentifier and skips malformed top-level years', () => {
		expect(
			normalizeListingPayload(
				{
					vehicleKey: 'demo-kestrix',
					modelYear: '2027 edition',
					vehicleIdentifier: { modelYear: '2026' },
				},
				options,
			)?.modelYear,
		).toBe(2026);
	});
	it.each(['27', '2027.5', '2e3', 'unknown'])('does not turn invalid year %s into a title year', (modelYear) => {
		expect(normalizeListingPayload({ vehicleKey: 'demo-kestrix', modelYear }, options)?.modelYear).toBeUndefined();
	});
});
