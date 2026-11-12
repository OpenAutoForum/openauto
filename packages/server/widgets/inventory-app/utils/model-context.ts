import type { DetailState } from '../hooks/useDetailController.js';
import type { InventoryVehicleSummary, SearchInput } from '../types/inventory.js';

export type SearchState = {
	meta: { total?: number; returned?: number };
	vehicles: InventoryVehicleSummary[];
};

export type SearchInputContext = Partial<{
	request: SearchInput;
	zipCode: string;
	latitude: number;
	longitude: number;
	model: string;
	trim: string;
	bodyStyle: string;
	productState: string;
	radiusMiles: number;
	priceMax: number;
	sort: string;
}>;

function summarizeVehicle(vehicle: InventoryVehicleSummary | null) {
	if (!vehicle) return null;

	return {
		vehicleKey: vehicle.vehicleKey,
		stockNumber: vehicle.stockNumber,
		title: [vehicle.modelYear, vehicle.make, vehicle.model].filter(Boolean).join(' '),
		trim: vehicle.trim,
		status: vehicle.statusLabel,
		highlights: vehicle.highlights,
		price: vehicle.priceLabel,
		dealerName: vehicle.dealerName,
		distance: vehicle.distanceLabel,
	};
}

function omitUndefined<T extends Record<string, unknown>>(value: T): T {
	return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T;
}

function getModelContextToolArguments(searchInput: SearchInputContext) {
	if (searchInput.request) return searchInput.request;
	return omitUndefined({
		postalCode: searchInput.zipCode,
		latitude: searchInput.latitude,
		longitude: searchInput.longitude,
		models: searchInput.model ? [searchInput.model] : undefined,
		trims: searchInput.trim ? [searchInput.trim] : undefined,
		bodyStyles: searchInput.bodyStyle ? [searchInput.bodyStyle] : undefined,
		productStates: searchInput.productState ? [searchInput.productState] : undefined,
		maxDistance: searchInput.radiusMiles,
		maxPrice: searchInput.priceMax,
		sortBy: searchInput.sort,
	});
}

/** Only a selection present in the current result set can describe the current widget. */
export function buildInventoryModelContext({
	searchState,
	searchInput,
	selectedVehicleKey,
	comparedVehicles = [],
	detailState,
}: {
	searchState: SearchState;
	searchInput: SearchInputContext;
	selectedVehicleKey?: string;
	comparedVehicles?: InventoryVehicleSummary[];
	detailState: DetailState;
}) {
	const selectedSummary = searchState.vehicles.find((vehicle) => vehicle.vehicleKey === selectedVehicleKey) ?? null;
	const selectedDetail =
		selectedSummary && detailState.detail?.vehicleKey === selectedVehicleKey ? detailState.detail : null;
	return {
		inventorySearch: {
			toolArguments: getModelContextToolArguments(searchInput),
			totalResults: searchState.meta.total ?? searchState.vehicles.length,
			loadedResults: searchState.vehicles.length,
			// Preserve the legacy field while making its loaded (not viewport) scope explicit.
			visibleResults: searchState.vehicles.length,
			visibleVehicleKeys: searchState.vehicles.map((vehicle) => vehicle.vehicleKey),
			visibleVehicles: searchState.vehicles.map(summarizeVehicle),
		},
		comparison: comparedVehicles.map((vehicle) => ({
			...summarizeVehicle(searchState.vehicles.find((v) => v.vehicleKey === vehicle.vehicleKey) ?? vehicle),
			inCurrentResults: searchState.vehicles.some((v) => v.vehicleKey === vehicle.vehicleKey),
		})),
		selectedVehicle: selectedDetail
			? {
					vehicleKey: selectedDetail.vehicleKey,
					title: [selectedDetail.modelYear, selectedDetail.make, selectedDetail.model].filter(Boolean).join(' '),
					trim: selectedDetail.trim,
					status: selectedDetail.statusLabel,
					highlights: selectedDetail.highlights,
					price: selectedDetail.priceHeadline,
					dealerName: selectedDetail.dealerName,
				}
			: summarizeVehicle(selectedSummary),
	};
}
