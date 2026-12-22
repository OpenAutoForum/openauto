/**
 * Search-result mapping for the widget.
 *
 * Maps the known InventorySearchOutput shape (from operations.ts) into
 * flat InventoryVehicleSummary objects the widget can render.
 *
 * We own both sides of the contract — the server output schema is defined
 * in @openautoforum/standards operations.ts and validated by outputSchema.
 */

import { PLACEHOLDER_IMAGE } from '../assets/placeholders.js';
import type {
	InventorySearchMeta,
	InventoryVehicleSummary,
	SearchInput,
	SearchOutput,
	SearchResult,
} from '../types/inventory.js';
import {
	type FormatterOptions,
	formatCurrencyPrecise,
	formatDistance,
	formatLabelFromIdentifier,
	formatOdometerLabel,
} from './formatters.js';
import { isRecord } from './helpers.js';
import { normalizeHighlights, normalizePresentation, previousPriceLabel } from './highlights.js';

// ── Tool input → widget state ────────────────────────────────────────

export function normalizeSearchInput(raw: unknown, output?: unknown) {
	const input: SearchInput = { ...(isRecord(raw) ? (raw as SearchInput) : {}) };
	const applied = isRecord(output) && isRecord(output.appliedFilters) ? output.appliedFilters : {};
	// Persist the effective account ZIP across widget calls without overriding explicit coordinates.
	if (
		!input.postalCode &&
		input.latitude == null &&
		input.longitude == null &&
		typeof applied.postalCode === 'string'
	) {
		input.postalCode = applied.postalCode;
	}
	return {
		request: input,
		zipCode: input.postalCode,
		latitude: input.latitude,
		longitude: input.longitude,
		make: input.makes?.[0],
		makes: input.makes,
		model: input.models?.[0],
		trim: input.trims?.[0],
		bodyStyle: input.bodyStyles?.[0],
		productState: input.productStates?.[0],
		radiusMiles: input.maxDistance,
		priceMax: input.maxPrice,
		sort: input.sortBy,
	};
}

// ── Tool response metadata → user location ───────────────────────────

export function normalizeUserLocation(raw: unknown): {
	latitude?: number;
	longitude?: number;
} {
	const metadata = isRecord(raw) ? raw : {};
	const userLocation = isRecord(metadata['openai/userLocation'])
		? (metadata['openai/userLocation'] as Record<string, unknown>)
		: {};

	const latitude = typeof userLocation.latitude === 'number' ? userLocation.latitude : undefined;
	const longitude = typeof userLocation.longitude === 'number' ? userLocation.longitude : undefined;

	if (latitude === 0 && longitude === 0) return {};
	return { latitude, longitude };
}

// ── Tool output → widget search state ────────────────────────────────

export function normalizeSearchPayload(
	raw: unknown,
	options: {
		fallbackBrand?: string;
		formatterOptions: FormatterOptions;
	},
): { meta: InventorySearchMeta; vehicles: InventoryVehicleSummary[] } {
	if (!isRecord(raw) || !Array.isArray((raw as SearchOutput).results)) {
		return { meta: {}, vehicles: [] };
	}

	const output = raw as SearchOutput;
	const presentation = normalizePresentation(output.presentation);
	const vehicles = output.results.map((result) => ({
		...mapSearchResult(result, options),
		presentation,
	}));

	return {
		meta: {
			total: output.totalResults,
			pagination: output.pagination,
			returned: vehicles.length,
			availableMakes: output.availableFilters?.makes,
			availableFilters: output.availableFilters,
			highlightsAreSimulated: vehicles.some((vehicle) =>
				vehicle.highlights?.some((highlight) => highlight.source.kind === 'DEMO'),
			),
		},
		vehicles,
	};
}

// ── Single search result → widget vehicle summary ────────────────────

function mapSearchResult(
	result: SearchResult,
	options: {
		fallbackBrand?: string;
		formatterOptions: FormatterOptions;
	},
): InventoryVehicleSummary {
	const primaryPrice = result.price?.prices?.[0];
	const numericPrice = primaryPrice?.value;
	const priceLabel = primaryPrice?.displayValue ?? formatCurrencyPrecise(numericPrice, options.formatterOptions);

	const dealerDistance = result.dealer?.distance;
	const distanceValue = dealerDistance?.value;
	const distanceUom = dealerDistance?.uom;
	const distanceMiles =
		distanceValue != null ? (distanceUom === 'km' ? distanceValue / 1.60934 : distanceValue) : undefined;
	const distanceLabel = distanceMiles != null ? formatDistance(distanceMiles, options.formatterOptions) : undefined;

	// Gate on the raw enum: a new car's delivery miles read as wear, not use.
	const showsMileage = result.productState === 'USED' || result.productState === 'CERTIFIED';
	const mileageLabel = showsMileage ? formatOdometerLabel(result.odometer, options.formatterOptions) : undefined;

	const highlights = normalizeHighlights(result.highlights);
	return {
		vehicleKey: result.vehicleKey,
		stockNumber: result.stockNumber,
		statusLabel: result.inventoryStatus ?? 'AVAILABLE',
		highlights,
		previousPriceLabel: previousPriceLabel(
			highlights,
			numericPrice,
			primaryPrice?.currencyCode,
			options.formatterOptions,
		),
		modelYear: result.modelYear ? Number(result.modelYear) : undefined,
		make: result.make ?? options.fallbackBrand,
		model: result.model,
		trim: result.trim,
		subtitle: result.engineTypeDescription,
		priceLabel,
		priceIsMsrp: primaryPrice?.priceTypes?.includes('MSRP') === true,
		numericPrice,
		currencyCode: primaryPrice?.currencyCode ?? options.formatterOptions.currencyCode,
		previousNumericPrice: highlights?.find((h) => h.code === 'PRICE_DROP')?.priceChange?.previousPrice?.value,
		mileageLabel,
		dealerName: result.dealer?.dealerName,
		distanceMiles,
		distanceLabel,
		imageUrl: result.primaryImageHref ?? PLACEHOLDER_IMAGE,
		exteriorColor: result.exteriorColor?.marketingName ?? result.exteriorColor?.descColor,
		interiorColor: result.interiorColor?.marketingName ?? result.interiorColor?.descColor,
		// Keep canonical fuel type enum code; UI layer is responsible for localization.
		fuelType: result.fuelType,
		driveTrain: result.driveTrain,
		transmission: result.transmission,
		productState: formatLabelFromIdentifier(result.productState),
		bodyStyle: result.bodyStyle,
	};
}
