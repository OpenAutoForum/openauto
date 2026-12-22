/**
 * Widget-side types matching the server's inventory tool contracts.
 *
 * These mirror the shapes from @openautoforum/standards operations.ts and types.ts.
 * We define them here rather than importing Zod schemas into the Vite bundle.
 */

import type { InventoryHighlight } from '@openautoforum/standards/vehicle';
import type {
	AvailableInventoryFilters as InventoryFilters,
	InventoryPagination,
	InventoryPresentation,
} from '@openautoforum/standards/vehicle/operations';

// ── Server output shapes (read-only, match operations.ts) ────────────

export type ToolResult = {
	structuredContent?: SearchOutput;
	content?: Array<{ type: string; text?: string }>;
	isError?: boolean;
};

export type SearchOutput = {
	totalResults: number;
	pagination?: InventoryPagination;
	presentation?: InventoryPresentation;
	results: SearchResult[];
	appliedFilters?: Record<string, unknown>;
	availableFilters?: AvailableInventoryFilters;
	SYSTEM_CONSTRAINT?: Record<string, unknown>;
};

export type AvailableInventoryFilters = InventoryFilters;

export type SearchResult = {
	vehicleKey: string;
	vin?: string;
	stockNumber: string;
	modelYear: string;
	make: string;
	model: string;
	trim: string;
	productState: string;
	inventoryStatus: string;
	highlights?: InventoryHighlight[];
	odometer?: { value: number; uom: string; display?: string };
	driveTrain?: string;
	transmission?: string;
	engineTypeDescription?: string;
	fuelType?: string;
	exteriorColor?: ColorDetail;
	interiorColor?: ColorDetail;
	price?: PriceSummary;
	primaryImageHref?: string;
	dealer?: SearchResultDealer;
	bodyStyle?: string;
	features?: string[];
	availableDate?: string;
};

export type ColorDetail = {
	colorDetailId?: string;
	colorCode?: string;
	descColor?: string;
	oemName?: string;
	marketingName?: string;
	dealerColor?: string;
};

export type PriceSummary = {
	prices?: Array<{
		value: number;
		priceTypes?: string[];
		displayValue?: string;
		currencyCode?: string;
	}>;
};

export type SearchResultDealer = {
	dealerId?: string;
	dealerName?: string;
	address?: string;
	city?: string;
	state?: string;
	distance?: { value: number; uom: string; display?: string };
};

// ── Server input shape (match operations.ts InventorySearchInput) ────

export type SearchInput = {
	offset?: number;
	limit?: number;
	makes?: string[];
	models?: string[];
	modelYears?: string[];
	trims?: string[];
	bodyStyles?: string[];
	fuelTypes?: string[];
	driveTrains?: string[];
	transmissions?: string[];
	exteriorColors?: string[];
	interiorColors?: string[];
	productStates?: string[];
	inventoryStatuses?: string[];
	minPrice?: number;
	maxPrice?: number;
	latitude?: number;
	longitude?: number;
	postalCode?: string;
	maxDistance?: number;
	distanceUnit?: string;
	sortBy?: string;
	sortDirection?: string;
};

// ── Widget rendering types ───────────────────────────────────────────

export type InventorySearchMeta = {
	pagination?: InventoryPagination;
	total?: number;
	returned?: number;
	/** Facet values the server derived from live inventory. Drives the make filter. */
	availableMakes?: string[];
	availableFilters?: AvailableInventoryFilters;
	highlightsAreSimulated?: boolean;
};

export type InventoryVehicleSummary = {
	vehicleKey: string;
	stockNumber?: string;
	statusLabel: string;
	highlights?: InventoryHighlight[];
	presentation?: InventoryPresentation;
	previousPriceLabel?: string;
	modelYear?: number;
	make?: string;
	model?: string;
	trim?: string;
	subtitle?: string;
	priceLabel?: string;
	priceIsMsrp?: boolean;
	numericPrice?: number;
	currencyCode?: string;
	previousNumericPrice?: number;
	mileageLabel?: string;
	dealerName?: string;
	distanceMiles?: number;
	distanceLabel?: string;
	imageUrl?: string;
	exteriorColor?: string;
	interiorColor?: string;
	fuelType?: string;
	driveTrain?: string;
	transmission?: string;
	productState?: string;
	bodyStyle?: string;
};

// ── Listing detail types (get_inventory_listing output) ──────────────

export type PriceLine = {
	label: string;
	amountLabel: string;
	amountValue?: number;
	emphasis?: boolean;
};

export type InventoryListingDetail = {
	vehicleKey: string;
	statusLabel: string;
	highlights?: InventoryHighlight[];
	presentation?: InventoryPresentation;
	previousPriceLabel?: string;
	heroImageUrl: string;
	imageUrls: string[];
	modelYear?: number;
	make?: string;
	model?: string;
	trim?: string;
	subtitle?: string;
	dealerName?: string;
	dealerAddress?: string;
	dealerPhone?: string;
	dealerUrl?: string;
	listingUrl?: string;
	isInventorySnapshot?: boolean;
	vin?: string;
	stockNumber?: string;
	exteriorColor?: string;
	interiorColor?: string;
	fuelType?: string;
	transmission?: string;
	driveTrain?: string;
	bodyStyle?: string;
	doors?: string;
	engine?: string;
	mileageLabel?: string;
	warrantyLabel?: string;
	priceHeadline?: string;
	priceLines: PriceLine[];
};
