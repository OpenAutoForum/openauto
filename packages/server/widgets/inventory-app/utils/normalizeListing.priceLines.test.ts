import { describe, expect, it } from 'vitest';
import type { InventoryListingDetail } from '../types/inventory.js';
import type { FormatterOptions } from './formatters.js';
import { formatCurrencyPrecise } from './formatters.js';
import { normalizeListingPayload } from './normalizeListing.js';

const MXN_FORMATTER_OPTIONS: FormatterOptions = {
	locale: 'es-MX',
	currencyCode: 'MXN',
	distanceUnit: 'km',
};

describe('normalizeListingPayload priceLines amountLabel', () => {
	it('uses price.displayValue when provided (including MXN suffix)', () => {
		const raw = {
			vehicleKey: 'veh-display',
			vehiclePriceSummaries: [
				{
					vehiclePriceName: 'MSRP',
					price: {
						value: 600000,
						displayValue: '$600,000.00 MXN',
						currencyCode: 'MXN',
					},
				},
			],
		} as Record<string, unknown>;

		const detail = normalizeListingPayload(raw, {
			fallbackBrand: 'Example Motors',
			formatterOptions: MXN_FORMATTER_OPTIONS,
		});

		const listing = detail as InventoryListingDetail;
		expect(listing.priceLines).toHaveLength(1);
		expect(listing.priceLines[0]?.amountLabel).toBe('$600,000.00 MXN');
	});

	it('falls back to formatCurrencyPrecise when displayValue is missing', () => {
		const raw = {
			vehicleKey: 'veh-formatted',
			vehiclePriceSummaries: [
				{
					vehiclePriceName: 'Retail Price',
					price: {
						value: 450000,
						currencyCode: 'MXN',
					},
				},
			],
		} as Record<string, unknown>;

		const detail = normalizeListingPayload(raw, {
			fallbackBrand: 'Example Motors',
			formatterOptions: MXN_FORMATTER_OPTIONS,
		});

		const listing = detail as InventoryListingDetail;
		expect(listing.priceLines).toHaveLength(1);
		// No displayValue provided, amountLabel should be the precise currency
		// formatted using the configured locale/currency.
		const expected = formatCurrencyPrecise(450000, MXN_FORMATTER_OPTIONS);
		expect(listing.priceLines[0]?.amountLabel).toBe(expected);
	});
});
