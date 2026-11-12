import { describe, expect, it } from 'vitest';
import { normalizeSearchPayload } from './normalizeSearch.js';

const options = {
	formatterOptions: {
		locale: 'en-US',
		currencyCode: 'USD',
		distanceUnit: 'mi' as const,
	},
};

function payload(result: Record<string, unknown>) {
	return {
		totalResults: 1,
		results: [
			{
				vehicleKey: 'v1',
				stockNumber: 'S1',
				modelYear: '2023',
				make: 'Northgate Motors',
				model: 'Kestrix',
				trim: 'Sport',
				inventoryStatus: 'AVAILABLE',
				...result,
			},
		],
	};
}

describe('normalizeSearchPayload — mileage', () => {
	it('exposes the odometer reading for used vehicles', () => {
		const { vehicles } = normalizeSearchPayload(
			payload({
				productState: 'USED',
				odometer: { value: 32500, uom: 'mi' },
			}),
			options,
		);
		expect(vehicles[0].mileageLabel).toBe('32,500 mi');
	});

	it('exposes the odometer reading for certified vehicles', () => {
		const { vehicles } = normalizeSearchPayload(
			payload({
				productState: 'CERTIFIED',
				odometer: { value: 18300, uom: 'mi' },
			}),
			options,
		);
		expect(vehicles[0].mileageLabel).toBe('18,300 mi');
	});

	it('omits mileage for new vehicles so delivery miles are not shown as use', () => {
		const { vehicles } = normalizeSearchPayload(
			payload({ productState: 'NEW', odometer: { value: 12, uom: 'mi' } }),
			options,
		);
		expect(vehicles[0].mileageLabel).toBeUndefined();
	});

	it('leaves mileage undefined when the result carries no odometer', () => {
		const { vehicles } = normalizeSearchPayload(payload({ productState: 'USED' }), options);
		expect(vehicles[0].mileageLabel).toBeUndefined();
	});
});
