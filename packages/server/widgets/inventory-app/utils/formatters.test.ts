import { describe, expect, it } from 'vitest';

import { type FormatterOptions, formatOdometerLabel } from './formatters.js';

const opts: FormatterOptions = {
	locale: 'en-US',
	currencyCode: 'USD',
	distanceUnit: 'mi',
};

describe('formatOdometerLabel', () => {
	it('prefers the provider-supplied display string', () => {
		expect(formatOdometerLabel({ value: 32500, uom: 'mi', display: '32.5k mi' }, opts)).toBe('32.5k mi');
	});

	it('formats value with locale grouping and the source unit', () => {
		expect(formatOdometerLabel({ value: 32500, uom: 'mi' }, opts)).toBe('32,500 mi');
	});

	it('keeps the source unit instead of converting to the display unit', () => {
		expect(formatOdometerLabel({ value: 52000, uom: 'km' }, opts)).toBe('52,000 km');
	});

	it('defaults to miles when the unit is missing', () => {
		expect(formatOdometerLabel({ value: 1200 }, opts)).toBe('1,200 mi');
	});

	it('returns undefined when there is no odometer reading', () => {
		expect(formatOdometerLabel(undefined, opts)).toBeUndefined();
		expect(formatOdometerLabel({}, opts)).toBeUndefined();
	});
});
