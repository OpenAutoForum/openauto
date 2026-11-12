import { describe, expect, it } from 'vitest';
import type { InventoryListingDetail, InventoryVehicleSummary } from '../types/inventory.js';
import { buildInventoryModelContext } from './model-context.js';

const first: InventoryVehicleSummary = {
	vehicleKey: 'rav4-1',
	statusLabel: 'At Dealer',
	make: 'Example Motors',
	model: 'Kestrix',
	modelYear: 2024,
	trim: 'Base',
};
const second: InventoryVehicleSummary = {
	...first,
	vehicleKey: 'rav4-2',
	trim: 'Plus',
};
const detail: InventoryListingDetail = {
	...first,
	heroImageUrl: 'https://example.com/car.jpg',
	imageUrls: [],
	priceLines: [],
};
function context(
	vehicles = [first, second],
	key: string | undefined = first.vehicleKey,
	loaded: InventoryListingDetail | null = detail,
) {
	return buildInventoryModelContext({
		searchState: { meta: { total: vehicles.length }, vehicles },
		searchInput: { request: { models: ['Kestrix'], maxPrice: 50000 } },
		selectedVehicleKey: key,
		detailState: {
			vehicleKey: loaded?.vehicleKey ?? null,
			detail: loaded,
			loading: false,
			error: null,
		},
	});
}

describe('inventory conversation context', () => {
	it('identifies both similar listings without selecting one on the list screen', () => {
		const result = context([first, second], '');
		expect(result.inventorySearch.visibleVehicles.map((v) => v?.trim)).toEqual(['Base', 'Plus']);
		expect(context([first, second], '').selectedVehicle).toBeNull();
	});
	it('keeps the selected key while detail is loading', () => {
		expect(context([first, second], second.vehicleKey, null).selectedVehicle).toMatchObject({
			vehicleKey: 'rav4-2',
			trim: 'Plus',
		});
	});
	it('ignores a late response for a different car after selection changes', () => {
		expect(context([first, second], second.vehicleKey).selectedVehicle).toMatchObject({
			vehicleKey: 'rav4-2',
			trim: 'Plus',
		});
	});
	it('clears a removed selection even while its old detail is still loaded', () => {
		expect(context([second]).selectedVehicle).toBeNull();
		expect(context([]).selectedVehicle).toBeNull();
	});
	it('preserves explicit search criteria and keeps a selection still in the results', () => {
		const result = context([first]);
		expect(result.selectedVehicle?.vehicleKey).toBe(first.vehicleKey);
		expect(result.inventorySearch.toolArguments).toEqual({
			models: ['Kestrix'],
			maxPrice: 50000,
		});
	});
});

it('publishes explicit comparison selections and flags listings outside current results', () => {
	const result = buildInventoryModelContext({
		searchState: { meta: { total: 80 }, vehicles: [first] },
		searchInput: { request: { maxPrice: 50000 } },
		comparedVehicles: [first, second],
		detailState: {
			vehicleKey: null,
			detail: null,
			loading: false,
			error: null,
		},
	});
	expect(result.inventorySearch.totalResults).toBe(80);
	expect(result.inventorySearch.loadedResults).toBe(1);
	expect(result.comparison).toMatchObject([
		{ vehicleKey: first.vehicleKey, inCurrentResults: true },
		{ vehicleKey: second.vehicleKey, inCurrentResults: false },
	]);
	expect(result.selectedVehicle).toBeNull();
});
