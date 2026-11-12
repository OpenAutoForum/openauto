/**
 * Vehicle / Inventory — Operation Contracts
 *
 * Input and output envelope schemas for inventory tool operations
 * as defined by the current vehicle MCP operation surface.
 *
 * These are transport-agnostic operation contracts — they define
 * what goes in and what comes out, independent of MCP, REST, or
 * any other protocol.
 *
 * @internal — no .meta({ id }) needed per AGENTS.md
 * NOTE: InventorySearchInputSchema uses .describe() because it is consumed
 * by an LLM (ChatGPT) as an MCP tool schema. Descriptions improve conformance.
 */

import { z } from 'zod';
import { DealerSchema } from '../dealer/index.js';
import {
	BodyStyleTypeSchema,
	DistanceUnitSchema,
	FuelTypeSchema,
	InventoryStatusTypeSchema,
	MetricValueSchema,
	PriceRangeSchema,
	ProductStateTypeSchema,
	SortFieldSchema,
} from '../shared/index.js';
import { ConversationLocaleSchema } from '../shared/primitives.js';
import {
	AppliedFiltersSchema,
	InventoryHighlightSchema,
	InventorySearchResultSchema,
	VehicleEconomySchema,
	VehicleEventSchema,
	VehicleIdentifierSchema,
	VehicleMediaSchema,
	VehicleOptionSchema,
	VehiclePriceSummarySchema,
	VehicleSpecificationSchema,
	WarrantySchema,
} from './types.js';

export const InventoryPresentationSchema = z.object({
	policyVersion: z.string().min(1).max(80).describe('Version of the server-resolved inventory presentation policy.'),
	availabilityMode: z
		.enum(['ALWAYS', 'EXCEPTIONS_ONLY'])
		.describe('Whether to show all availability labels or only exceptional statuses.'),
	maxPrimaryHighlights: z.number().int().min(0).max(3).describe('Maximum commercial highlights shown per vehicle.'),
	maxSecondaryHighlights: z
		.number()
		.int()
		.min(0)
		.max(3)
		.describe('Maximum certification or powertrain highlights shown per vehicle.'),
	highlightsAreSimulated: z.boolean().optional(),
});
export type InventoryPresentation = z.infer<typeof InventoryPresentationSchema>;

// ── search_inventory ─────────────────────────────────────────────────

export const InventorySearchInputSchema = z
	.object({
		conversationLocale: ConversationLocaleSchema,
		offset: z
			.number()
			.int()
			.nonnegative()
			.optional()
			.describe(
				'Zero-based offset in the matching ordered inventory. Omit or use 0 for a new search; use pagination.nextOffset to load more with the same filters and sort.',
			),
		limit: z
			.number()
			.int()
			.min(1)
			.max(30)
			.optional()
			.describe('Maximum number of listings returned in this page, from 1 to 30. Defaults to 30.'),
		models: z.array(z.string()).optional().describe('Model names to filter by, e.g. ["Model A", "Model B"].'),
		makes: z
			.array(z.string())
			.optional()
			.describe('Makes to filter by. Use values returned in availableFilters.makes.'),
		modelYears: z.array(z.string()).optional().describe('Model years to filter by, e.g. ["2024", "2025"].'),
		trims: z.array(z.string()).optional().describe('Trim levels to filter by, e.g. ["Base", "Touring"].'),
		bodyStyles: z.array(BodyStyleTypeSchema).optional().describe('Body styles to filter by, e.g. ["SUV", "SEDAN"].'),
		fuelTypes: z.array(FuelTypeSchema).optional().describe('Fuel types to filter by, e.g. ["GASOLINE", "ELECTRIC"].'),
		driveTrains: z.array(z.string()).optional().describe('Drive trains to filter by, e.g. ["AWD"].'),
		transmissions: z.array(z.string()).optional().describe('Transmissions to filter by, e.g. ["8-speed automatic"].'),
		exteriorColors: z
			.array(z.string())
			.optional()
			.describe('Exterior colors to filter by (substring match), e.g. ["Black", "White"].'),
		interiorColors: z
			.array(z.string())
			.optional()
			.describe('Interior colors to filter by (substring match), e.g. ["Black"].'),
		productStates: z
			.array(ProductStateTypeSchema)
			.optional()
			.describe('Product states to filter by, e.g. ["NEW", "CERTIFIED", "USED"].'),
		inventoryStatuses: z
			.array(InventoryStatusTypeSchema)
			.optional()
			.describe('Inventory statuses to filter by, e.g. ["AVAILABLE"].'),
		minPrice: z.number().optional().describe('Minimum price in dollars, e.g. 30000.'),
		maxPrice: z.number().optional().describe('Maximum price in dollars, e.g. 70000.'),
		latitude: z.number().optional().describe('User latitude for distance calculation.'),
		longitude: z.number().optional().describe('User longitude for distance calculation.'),
		postalCode: z
			.string()
			.regex(/^\d{5}(-\d{4})?$/, 'Must be a US ZIP code, e.g. "30301" or "30301-1234".')
			.optional()
			.describe('US ZIP code for location, e.g. "30301". Alternative to lat/lng. Only US ZIP codes are supported.'),
		maxDistance: z.number().optional().describe('Maximum distance from location in distanceUnit.'),
		distanceUnit: DistanceUnitSchema.optional().describe('Distance unit. Defaults to MILES.'),
		sortBy: SortFieldSchema.optional().describe(
			'Sort field. Use "sortBy" not "sort". Valid values: DISTANCE, PRICE_ASC, PRICE_DESC, MODEL_YEAR, RELEVANCE. Use PRICE_ASC for cheapest first and PRICE_DESC for highest price first; do not use "price".',
		),
		sortDirection: z.enum(['ASC', 'DESC']).optional().describe('Sort direction: ASC or DESC.'),
	})
	.strict();

export type InventorySearchInput = z.infer<typeof InventorySearchInputSchema>;

export const AvailableInventoryFiltersSchema = z.object({
	scope: z.literal('brand'),
	models: z.array(z.string()),
	modelYears: z.array(z.string()),
	trims: z.array(z.string()),
	bodyStyles: z.array(BodyStyleTypeSchema),
	fuelTypes: z.array(FuelTypeSchema),
	driveTrains: z.array(z.string()),
	transmissions: z.array(z.string()),
	exteriorColors: z.array(z.string()),
	interiorColors: z.array(z.string()),
	productStates: z.array(ProductStateTypeSchema),
	inventoryStatuses: z.array(InventoryStatusTypeSchema),
	makes: z.array(z.string()).optional(),
	makeCounts: z
		.array(z.object({ make: z.string(), count: z.number().int().nonnegative() }))
		.optional()
		.describe(
			'[Open Auto extension] Counts across matching inventory with all requested constraints except makes applied, before pagination.',
		),
	priceRange: PriceRangeSchema,
});

export type AvailableInventoryFilters = z.infer<typeof AvailableInventoryFiltersSchema>;

export const InventoryPaginationSchema = z.object({
	offset: z.number().int().nonnegative(),
	limit: z.number().int().min(1).max(30),
	returned: z.number().int().nonnegative(),
	hasMore: z.boolean(),
	nextOffset: z.number().int().nonnegative().optional(),
});
export type InventoryPagination = z.infer<typeof InventoryPaginationSchema>;

export const InventorySearchOutputSchema = z.object({
	conversationLocale: ConversationLocaleSchema,
	totalResults: z.number().int(),
	pagination: InventoryPaginationSchema.optional(),
	results: z.array(InventorySearchResultSchema),
	presentation: InventoryPresentationSchema.optional(),
	appliedFilters: AppliedFiltersSchema.optional(),
	availableFilters: AvailableInventoryFiltersSchema.optional(),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type InventorySearchOutput = z.infer<typeof InventorySearchOutputSchema>;

// ── get_inventory_filters ────────────────────────────────────────────
// Deprecated: search_inventory now returns availableFilters and uses
// semantic tool errors for invalid filter values. This retained transition
// contract is intentionally simplified and does not preserve the former
// facet/count response shape.

/** @deprecated Use search_inventory availableFilters instead. */
export const InventoryGetFilterOptionsInputSchema = z
	.object({
		model: z.string().optional().describe('Scope filter options to a specific model, e.g. "Model A".'),
		productState: ProductStateTypeSchema.optional().describe('Scope filter options to a product state, e.g. "NEW".'),
	})
	.strict();

export type InventoryGetFilterOptionsInput = z.infer<typeof InventoryGetFilterOptionsInputSchema>;

/** @deprecated Use InventorySearchOutputSchema.availableFilters instead. */
export const InventoryGetFilterOptionsOutputSchema = z.object({
	models: z.array(z.string()),
	modelYears: z.array(z.string()),
	trims: z.array(z.string()),
	driveTrains: z.array(z.string()),
	transmissions: z.array(z.string()),
	exteriorColors: z.array(z.string()),
	interiorColors: z.array(z.string()),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type InventoryGetFilterOptionsOutput = z.infer<typeof InventoryGetFilterOptionsOutputSchema>;

// ── get_inventory_listing ────────────────────────────────────────────

export const InventoryGetListingInputSchema = z
	.object({
		conversationLocale: ConversationLocaleSchema,
		vehicleKey: z.string().describe('Unique vehicle identifier, e.g. "model-a-001".'),
	})
	.strict();

export type InventoryGetListingInput = z.infer<typeof InventoryGetListingInputSchema>;

export const InventoryGetListingOutputSchema = z.object({
	conversationLocale: ConversationLocaleSchema,
	vehicleKey: z.string(),
	highlights: z.array(InventoryHighlightSchema).max(12).optional(),
	presentation: InventoryPresentationSchema.optional(),
	listingHref: z
		.string()
		.url()
		.describe('[Open Auto extension] Public detail URL for this vehicle listing.')
		.optional(),
	vehicleIdentifier: VehicleIdentifierSchema,
	productState: ProductStateTypeSchema,
	inventoryStatus: InventoryStatusTypeSchema,
	condition: z.string().optional(),
	odometer: MetricValueSchema.optional(),
	vehicleSpecification: VehicleSpecificationSchema.optional(),
	vehicleOptions: z.array(VehicleOptionSchema).optional(),
	vehicleEconomies: z.array(VehicleEconomySchema).optional(),
	vehiclePriceSummaries: z.array(VehiclePriceSummarySchema).optional(),
	vehicleMedias: z.array(VehicleMediaSchema).optional(),
	dealer: DealerSchema.optional(),
	distance: MetricValueSchema.optional(),
	warranties: z.array(WarrantySchema).optional(),
	vehicleEvents: z.array(VehicleEventSchema).optional(),
	availableDate: z.string().optional(),
	deliveryMethod: z.array(z.string()).optional(),
	campaignCodes: z.array(z.string()).optional(),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type InventoryGetListingOutput = z.infer<typeof InventoryGetListingOutputSchema>;
