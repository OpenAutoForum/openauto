import { describe, expect, it, vi } from 'vitest';
import { parseDealerSearchScope } from './dealer-search-scope.js';

describe('parseDealerSearchScope', () => {
	it('defaults to a 50mi radius when undefined', () => {
		expect(parseDealerSearchScope(undefined)).toEqual({
			kind: 'radius',
			maxMiles: 50,
		});
	});

	it('parses a bare number as a radius in miles', () => {
		expect(parseDealerSearchScope('100')).toEqual({
			kind: 'radius',
			maxMiles: 100,
		});
	});

	it('parses "unlimited" as the unlimited scope', () => {
		expect(parseDealerSearchScope('unlimited')).toEqual({ kind: 'unlimited' });
	});

	it('parses "country:us" as a country scope, case-insensitively', () => {
		expect(parseDealerSearchScope('country:us')).toEqual({
			kind: 'country',
			countryCode: 'US',
		});
		expect(parseDealerSearchScope('country:US')).toEqual({
			kind: 'country',
			countryCode: 'US',
		});
	});

	it('falls back to the 50mi default and logs a warning for an unrecognized value', () => {
		const warnSpy = vi.fn();
		expect(parseDealerSearchScope('contry:us', { warn: warnSpy })).toEqual({
			kind: 'radius',
			maxMiles: 50,
		});
		expect(warnSpy).toHaveBeenCalledOnce();
	});

	it('falls back to the 50mi default for a negative number', () => {
		const warnSpy = vi.fn();
		expect(parseDealerSearchScope('-5', { warn: warnSpy })).toEqual({
			kind: 'radius',
			maxMiles: 50,
		});
		expect(warnSpy).toHaveBeenCalledOnce();
	});
});

it.each(['UNLIMITED', 'Unlimited', ' unlimited '])('normalizes operator spelling %s', (value) => {
	expect(parseDealerSearchScope(value)).toEqual({ kind: 'unlimited' });
});
it.each(['', '0', 'country:'])('uses the safe default for %j', (value) => {
	expect(parseDealerSearchScope(value)).toEqual({
		kind: 'radius',
		maxMiles: 50,
	});
});
