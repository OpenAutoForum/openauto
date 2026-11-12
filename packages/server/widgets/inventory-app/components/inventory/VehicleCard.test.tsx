import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createIntl, RawIntlProvider } from 'react-intl';
import { describe, expect, it } from 'vitest';
import en from '../../../shared/i18n/messages/en-US.js';
import pt from '../../../shared/i18n/messages/pt-BR.js';
import { normalizeSearchPayload } from '../../utils/normalizeSearch.js';
import { VehicleCard } from './VehicleCard.js';

describe('vehicle card mileage row', () => {
	it.each(['LIST', 'MSRP'])('labels a new car price from its declared %s type', (priceType) => {
		const { vehicles } = normalizeSearchPayload(
			{
				results: [
					{
						vehicleKey: 'price-test',
						productState: 'NEW',
						price: {
							prices: [
								{
									value: 30000,
									displayValue: '$30,000',
									priceTypes: [priceType],
								},
							],
						},
					},
				],
			},
			{
				formatterOptions: {
					locale: 'en-US',
					currencyCode: 'USD',
					distanceUnit: 'mi',
				},
			},
		);
		const html = renderToStaticMarkup(
			createElement(
				RawIntlProvider,
				{ value: createIntl({ locale: 'en-US', messages: en }) },
				createElement(VehicleCard, {
					vehicle: vehicles[0],
					fallbackBrand: 'Demo',
					loading: false,
					selected: false,
					onView: () => {},
				}),
			),
		);
		expect(html.includes('MSRP')).toBe(priceType === 'MSRP');
		expect(html).toContain('$30,000');
	});
	it.each([false, true])('keeps an accurate localized row in sidebar=%s', (sidebarLayout) => {
		for (const [locale, messages, newLabel, missingLabel] of [
			['en-US', en, 'New', 'Mileage unavailable'],
			['pt-BR', pt, 'Novo', 'Quilometragem não informada'],
		] as const) {
			for (const [productState, odometer, expected] of [
				['NEW', { value: 10, uom: 'mi' }, newLabel],
				['USED', { value: 0, uom: 'mi' }, '0 mi'],
				['CERTIFIED', { value: 123, uom: 'mi' }, '123 mi'],
				['USED', undefined, missingLabel],
			] as const) {
				const { vehicles } = normalizeSearchPayload(
					{ results: [{ vehicleKey: 'test', productState, odometer }] },
					{
						formatterOptions: {
							locale,
							currencyCode: 'USD',
							distanceUnit: 'mi',
						},
					},
				);
				const html = renderToStaticMarkup(
					createElement(
						RawIntlProvider,
						{ value: createIntl({ locale, messages }) },
						createElement(VehicleCard, {
							vehicle: vehicles[0],
							fallbackBrand: 'Demo',
							loading: false,
							selected: false,
							sidebarLayout,
							onView: () => {},
						}),
					),
				);
				expect(html).toContain(expected);
				expect(html).not.toContain('10 mi');
				expect(html).not.toContain('undefined');
			}
		}
	});
});
