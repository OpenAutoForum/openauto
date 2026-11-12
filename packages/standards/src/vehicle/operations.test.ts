import { describe, expect, it } from 'vitest';
import { AvailableInventoryFiltersSchema, InventorySearchInputSchema } from './operations.js';

describe('InventorySearchInputSchema', () => {
	it('accepts an optional makes array filter', () => {
		const parsed = InventorySearchInputSchema.parse({
			makes: ['Kestrel', 'Testmotors'],
		});
		expect(parsed.makes).toEqual(['Kestrel', 'Testmotors']);
	});

	it('still accepts input with no makes field (backward compatible)', () => {
		const parsed = InventorySearchInputSchema.parse({ models: ['Model A'] });
		expect(parsed.makes).toBeUndefined();
	});
});

describe('AvailableInventoryFiltersSchema', () => {
	it('accepts a makes array of strings', () => {
		const parsed = AvailableInventoryFiltersSchema.parse({
			scope: 'brand',
			models: [],
			modelYears: [],
			trims: [],
			bodyStyles: [],
			fuelTypes: [],
			driveTrains: [],
			transmissions: [],
			exteriorColors: [],
			interiorColors: [],
			productStates: [],
			inventoryStatuses: [],
			makes: ['Kestrel', 'Testmotors'],
			priceRange: { min: 0, max: 0, currencyCode: 'USD' },
		});
		expect(parsed.makes).toEqual(['Kestrel', 'Testmotors']);
	});
});

it('accepts legacy available filters without makes and rejects invalid make types', () => {
	const legacy = {
		scope: 'brand',
		models: [],
		modelYears: [],
		trims: [],
		bodyStyles: [],
		fuelTypes: [],
		driveTrains: [],
		transmissions: [],
		exteriorColors: [],
		interiorColors: [],
		productStates: [],
		inventoryStatuses: [],
		priceRange: { min: 0, max: 0, currencyCode: 'USD' },
	};
	expect(AvailableInventoryFiltersSchema.safeParse(legacy).success).toBe(true);
	expect(AvailableInventoryFiltersSchema.safeParse({ ...legacy, makes: [123] }).success).toBe(false);
});
