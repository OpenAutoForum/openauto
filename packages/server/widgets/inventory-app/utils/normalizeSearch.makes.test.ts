import { describe, expect, it } from 'vitest';
import { normalizeSearchInput } from './normalizeSearch.js';

describe('normalizeSearchInput — makes', () => {
	it('retains an account ZIP returned by the server without overwriting explicit location', () => {
		const output = { appliedFilters: { postalCode: '97701' } };
		expect(normalizeSearchInput({}, output).request).toEqual({
			postalCode: '97701',
		});
		expect(normalizeSearchInput({ postalCode: '10001' }, output).request).toEqual({ postalCode: '10001' });
		expect(normalizeSearchInput({ latitude: 1, longitude: 2 }, output).request).toEqual({ latitude: 1, longitude: 2 });
	});
	it('preserves every selected make in the normalized state', () => {
		const normalized = normalizeSearchInput({ makes: ['Example Motors', 'Northgate Motors'] });
		expect(normalized.makes).toEqual(['Example Motors', 'Northgate Motors']);
	});

	it('leaves make undefined when makes is absent', () => {
		const normalized = normalizeSearchInput({});
		expect(normalized.makes).toBeUndefined();
	});
});
