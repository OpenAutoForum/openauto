import { describe, expect, it } from 'vitest';

import {
	DEFAULT_FORMATTER_OPTIONS,
	formatCurrency,
	formatCurrencyPrecise,
	formatDate,
	formatDateLong,
	formatDistance,
	formatDistanceWithUnit,
	formatLabelFromIdentifier,
	formatMileage,
	formatTime,
	getLocaleConfig,
} from './formatters.js';

const opts = DEFAULT_FORMATTER_OPTIONS;
describe('formatCurrency', () => {
	it('formats currency without decimals', () => {
		expect(formatCurrency(29000, opts)).toBe('$29,000');
	});
	it('returns undefined for undefined input', () => {
		expect(formatCurrency(undefined, opts)).toBeUndefined();
	});
});

describe('formatCurrencyPrecise', () => {
	it('formats currency with two decimal places', () => {
		expect(formatCurrencyPrecise(29000.5, opts)).toBe('$29,000.50');
	});
	it('returns undefined for undefined input', () => {
		expect(formatCurrencyPrecise(undefined, opts)).toBeUndefined();
	});
});

describe('formatDate', () => {
	it('formats a date-only value', () => {
		expect(formatDate('2025-01-27')).toMatch(/Jan.*27.*2025/);
	});
	it('extracts the date from an ISO timestamp', () => {
		expect(formatDate('2025-01-27T09:00:00')).toMatch(/Jan.*27.*2025/);
	});
});

describe('formatDateLong', () => {
	it('formats a date with full weekday and month names', () => {
		expect(formatDateLong('2025-01-27')).toMatch(/Monday.*January.*27.*2025/);
	});
	it('extracts the date from an ISO timestamp', () => {
		expect(formatDateLong('2025-01-27T09:00:00')).toMatch(/Monday.*January.*27.*2025/);
	});
});

describe('getLocaleConfig', () => {
	it('uses BRL/km/24-hour for pt and pt-BR locales', () => {
		const pt = getLocaleConfig('pt');
		const ptBr = getLocaleConfig('pt-BR');
		const ptBrLower = getLocaleConfig('pt-br');

		for (const config of [pt, ptBr, ptBrLower]) {
			expect(config.currency).toBe('BRL');
			expect(config.distanceUnit).toBe('km');
			expect(config.use24Hour).toBe(true);
		}
	});

	it('uses MXN/km/24-hour for es-MX locale', () => {
		const esMx = getLocaleConfig('es-MX');
		const esMxLower = getLocaleConfig('es-mx');

		for (const config of [esMx, esMxLower]) {
			expect(config.currency).toBe('MXN');
			expect(config.distanceUnit).toBe('km');
			expect(config.use24Hour).toBe(true);
		}
	});

	it('treats all es* locales as es-MX', () => {
		const esGeneric = getLocaleConfig('es');
		const esEs = getLocaleConfig('es-ES');

		for (const config of [esGeneric, esEs]) {
			expect(config.currency).toBe('MXN');
			expect(config.distanceUnit).toBe('km');
			expect(config.use24Hour).toBe(true);
		}
	});

	it('defaults to USD/mi/12-hour for other locales', () => {
		const enUs = getLocaleConfig('en-US');
		const frFr = getLocaleConfig('fr-FR');

		for (const config of [enUs, frFr]) {
			expect(config.currency).toBe('USD');
			expect(config.distanceUnit).toBe('mi');
			expect(config.use24Hour).toBe(false);
		}
	});
});

describe('formatTime', () => {
	it('formats 24-hour input as 12-hour time for en-US', () => {
		expect(formatTime('09:00')).toMatch(/9:00\s*AM/i);
	});

	it('uses 24-hour time for es-MX', () => {
		const formatted = formatTime('09:30', 'es-MX');
		// Expect a 24-hour style output without AM/PM markers.
		expect(formatted.toLowerCase()).toContain('09:30');
	});

	it('uses 12-hour time for en-US', () => {
		const formatted = formatTime('09:30', 'en-US');
		// Expect an AM/PM marker for US locale.
		expect(formatted.toLowerCase()).toMatch(/am|pm/);
	});
});

describe('formatMileage', () => {
	it('formats mileage with a unit suffix', () => {
		expect(formatMileage(12500, opts)).toBe('12,500 mi');
	});
	it('returns undefined for undefined input', () => {
		expect(formatMileage(undefined, opts)).toBeUndefined();
	});
	it('converts mileage to kilometers when configured', () => {
		expect(formatMileage(100, { ...opts, distanceUnit: 'km' })).toMatch(/km/);
	});
});

describe('formatDistance', () => {
	it('formats distances in miles', () => {
		expect(formatDistance(5, opts)).toMatch(/miles?/i);
	});
	it('formats distances in kilometers when configured', () => {
		expect(formatDistance(5, { ...opts, distanceUnit: 'km' })).toMatch(/km/);
	});
	it('returns undefined for undefined input', () => {
		expect(formatDistance(undefined, opts)).toBeUndefined();
	});
});

describe('formatLabelFromIdentifier', () => {
	it('title-cases an identifier', () => {
		expect(formatLabelFromIdentifier('fuel_type')).toBe('Fuel Type');
	});
	it('returns undefined for empty or undefined input', () => {
		expect(formatLabelFromIdentifier('')).toBeUndefined();
		expect(formatLabelFromIdentifier(undefined)).toBeUndefined();
	});
});

describe('formatDistanceWithUnit', () => {
	it('uses km for pt-BR', () => {
		const formatted = formatDistanceWithUnit(10, 'pt-BR');
		expect(formatted).toMatch(/km$/);
	});

	it('uses km for es-MX', () => {
		const formatted = formatDistanceWithUnit(10, 'es-MX');
		expect(formatted).toMatch(/km$/);
	});

	it('uses mi for en-US', () => {
		const formatted = formatDistanceWithUnit(10, 'en-US');
		expect(formatted).toMatch(/mile/);
	});
});
