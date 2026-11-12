import { describe, expect, it } from 'vitest';
import { InventoryHighlightSchema, InventorySearchResultSchema } from './types.js';
import { InventoryGetListingOutputSchema, InventorySearchOutputSchema } from './operations.js';

const vehicle = {
	vehicleKey: 'one',
	stockNumber: 'one',
	modelYear: '2024',
	make: 'Demo',
	model: 'Car',
	trim: 'Base',
	productState: 'USED',
	inventoryStatus: 'AVAILABLE',
};
const highlight = {
	code: 'CLIENT:FEATURED',
	label: 'Featured',
	labelLocale: 'en-US',
	category: 'COMMERCIAL',
	source: { kind: 'DEMO', sourceId: 'demo', snapshotDate: '2026-10-16' },
};

describe('additive inventory highlight contracts', () => {
	it('accepts legacy payloads without introducing invented empty arrays', () => {
		expect(InventorySearchResultSchema.parse(vehicle)).not.toHaveProperty('highlights');
		expect(
			InventorySearchOutputSchema.parse({
				totalResults: 1,
				results: [vehicle],
			}),
		).not.toHaveProperty('presentation');
		const detail = InventoryGetListingOutputSchema.parse({
			vehicleKey: 'one',
			vehicleIdentifier: { ...vehicle, vin: 'demo' },
			productState: 'USED',
			inventoryStatus: 'AVAILABLE',
		});
		expect(detail).not.toHaveProperty('highlights');
	});
	it('preserves empty arrays and namespaced highlights through search and detail parsing', () => {
		expect(InventorySearchResultSchema.parse({ ...vehicle, highlights: [] }).highlights).toEqual([]);
		expect(InventorySearchResultSchema.parse({ ...vehicle, highlights: [highlight] }).highlights).toEqual([highlight]);
		expect(
			InventoryGetListingOutputSchema.parse({
				vehicleKey: 'one',
				vehicleIdentifier: { ...vehicle, vin: 'demo' },
				productState: 'USED',
				inventoryStatus: 'AVAILABLE',
				highlights: [highlight],
			}).highlights,
		).toEqual([highlight]);
	});
	it('rejects malformed codes, unbounded labels and invalid provenance dates', () => {
		for (const invalid of [
			{ ...highlight, code: 'any code' },
			{ ...highlight, label: '' },
			{ ...highlight, label: '   ' },
			{ ...highlight, label: 'x'.repeat(81) },
			{
				...highlight,
				source: { ...highlight.source, snapshotDate: '2026-19-99' },
			},
		]) {
			expect(InventoryHighlightSchema.safeParse(invalid).success).toBe(false);
		}
	});
});
