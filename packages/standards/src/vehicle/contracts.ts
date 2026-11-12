/**
 * @internal
 * Vehicle / Inventory Data Agent — A2A Contracts
 *
 * Request/response schemas for the inventory data agent.
 * Aligned with spec v0.5.0 §2.1 (inventory/catalog operations).
 *
 * Implemented operations:
 *   - SearchInventory — filter-based dealer lot search with pagination
 *   - GetInventoryListing — full detail page for a single inventory vehicle
 *   - GetFilterOptions — available filter facets for inventory search UI
 */
import { z } from 'zod';
import {
	AppliedFiltersSchema,
	FilterFacetSchema,
	InventorySearchResultSchema,
	InventoryHighlightSchema,
	VehicleMediaSchema,
	VehicleOptionSchema,
	VehiclePriceSummarySchema,
	VehicleSpecificationSchema,
} from './types.js';

// ── SearchInventory ──────────────────────────────────────────────────

export const SearchInventoryRequestSchema = z
	.object({
		filters: AppliedFiltersSchema.optional().describe('Optional filters to narrow the search'),
		dealerId: z.string().optional().describe('Restrict results to a specific dealer'),
		limit: z.number().int().min(1).max(100).optional().default(20).describe('Max results to return'),
		offset: z.number().int().min(0).optional().default(0).describe('Pagination offset'),
	})
	.describe('Search dealer lot inventory with optional filters');

export type SearchInventoryRequest = z.infer<typeof SearchInventoryRequestSchema>;

export const SearchInventoryResponseSchema = z
	.object({
		results: z.array(InventorySearchResultSchema).describe('Matching inventory vehicles'),
		totalCount: z.number().int().describe('Total matching vehicles before pagination'),
		appliedFilters: AppliedFiltersSchema.optional().describe('Echo of filters applied'),
	})
	.describe('Inventory search results with pagination metadata');

export type SearchInventoryResponse = z.infer<typeof SearchInventoryResponseSchema>;

// ── GetInventoryListing ──────────────────────────────────────────────

export const GetInventoryListingRequestSchema = z
	.object({
		vehicleKey: z.string().describe('Unique inventory vehicle key'),
	})
	.describe('Get full listing detail for a single inventory vehicle');

export type GetInventoryListingRequest = z.infer<typeof GetInventoryListingRequestSchema>;

export const GetInventoryListingResponseSchema = z
	.object({
		vehicleKey: z.string(),
		specification: VehicleSpecificationSchema.optional(),
		options: z.array(VehicleOptionSchema).optional(),
		priceSummary: VehiclePriceSummarySchema.optional(),
		highlights: z.array(InventoryHighlightSchema).max(12).optional(),
		media: z.array(VehicleMediaSchema).optional(),
	})
	.describe('Full inventory listing detail including specification, pricing, and media');

export type GetInventoryListingResponse = z.infer<typeof GetInventoryListingResponseSchema>;

// ── GetFilterOptions ─────────────────────────────────────────────────

export const GetFilterOptionsRequestSchema = z
	.object({
		model: z.string().optional().describe('Optionally scope facets to a specific model'),
	})
	.describe('Get available filter facets for inventory search');

export type GetFilterOptionsRequest = z.infer<typeof GetFilterOptionsRequestSchema>;

export const GetFilterOptionsResponseSchema = z
	.object({
		facets: z.array(FilterFacetSchema).describe('Available filter facets with counts'),
	})
	.describe('Filter facets for inventory search UI');

export type GetFilterOptionsResponse = z.infer<typeof GetFilterOptionsResponseSchema>;
