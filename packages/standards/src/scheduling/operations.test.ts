import { describe, expect, it } from 'vitest';
import {
	GetServiceOptionsByMileageOutputSchema,
	GetServiceOptionsInputSchema,
	GetServiceOptionsOutputSchema,
} from './operations.js';

const input = { dealerId: '10001', vin: 'DEMO0000000000001', mileage: 18500 };

describe('service recommendation units (additive compatibility)', () => {
	it('defaults absent mileageUnit to mi and accepts explicit km/mi', () => {
		expect(GetServiceOptionsInputSchema.parse(input).mileageUnit).toBe('mi');
		expect(GetServiceOptionsInputSchema.parse({ ...input, mileageUnit: 'km' }).mileageUnit).toBe('km');
		expect(GetServiceOptionsInputSchema.parse({ ...input, mileageUnit: 'mi' }).mileageUnit).toBe('mi');
		expect(
			GetServiceOptionsInputSchema.safeParse({
				...input,
				mileageUnit: 'meters',
			}).success,
		).toBe(false);
	});
	it('retains legacy output while accepting explicit km intervals with correct fractional miles', () => {
		const legacy = {
			vehicleMaintenanceInterval: { intervalMileage: 10000 },
			servicesAtClosestIntervals: [{ intervalMileage: 20000, serviceOperations: [] }],
		};
		expect(GetServiceOptionsByMileageOutputSchema.parse(legacy)).toEqual(legacy);
		const kilometers = 20000;
		const output = {
			vehicleMaintenanceInterval: {
				intervalMileage: 10000 / 1.609344,
				intervalKilometers: 10000,
			},
			servicesAtClosestIntervals: [
				{
					intervalMileage: kilometers / 1.609344,
					intervalKilometers: kilometers,
					serviceOperations: [],
				},
			],
		};
		const parsed = GetServiceOptionsOutputSchema.parse(output);
		expect(parsed.servicesAtClosestIntervals?.[0]?.intervalMileage).toBeCloseTo(12427.4238);
		expect(parsed.servicesAtClosestIntervals?.[0]?.intervalKilometers).toBe(20000);
		expect(parsed.vehicleMaintenanceInterval?.intervalMileage).toBeCloseTo(6213.7119);
	});
	it('does not replace the required legacy miles field with a kilometer-only field', () => {
		expect(
			GetServiceOptionsByMileageOutputSchema.safeParse({
				vehicleMaintenanceInterval: {},
				servicesAtClosestIntervals: [{ intervalKilometers: 10000, serviceOperations: [] }],
			}).success,
		).toBe(false);
	});
});
