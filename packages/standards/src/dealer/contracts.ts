/**
 * @internal
 * Dealer Data Agent — A2A Contracts
 *
 * Request/response schemas for the dealer data agent.
 * Covers dealer directory operations (search, get) for the current MCP operation surface.
 *
 * The dealer agent owns the OEM dealer directory — public, relatively static
 * data (name, location, contact, website). Service capabilities, pricing,
 * and availability belong to the scheduling domain on the dealership platform.
 *
 * Auth: noauth — dealer directory data is public.
 */

import { z } from 'zod';
import { DealerSchema } from './types.js';

// ─── searchDealers ────────────────────────────────────────────────────────────────────────

export const SearchDealersRequestSchema = z.object({
	postalCode: z.string().describe('Postal/zip code to search near').optional(),
	latitude: z.number().describe('Latitude for geo search').optional(),
	longitude: z.number().describe('Longitude for geo search').optional(),
	query: z.string().describe('Free-text search — matches against dealer name').optional(),
	maxDistance: z.number().positive().describe('Maximum distance from search point (default unit: miles)').optional(),
	distanceUnit: z.enum(['mi', 'km']).describe('Unit for maxDistance and returned distance values').optional(),
	brand: z.string().describe('Filter by brand (e.g. "example-motors")').optional(),
	city: z.string().describe("City name (e.g. 'New York', 'Atlanta', 'Boston')").optional(),
	state: z
		.string()
		.describe(
			"State abbreviation (e.g. 'NY' for New York, 'GA' for Georgia, 'MA' for Massachusetts). For other countries, use appropriate administrative region abbreviations or name of country (e.g. 'SP' or 'Brazil' for São Paulo, Brazil)",
		)
		.optional(),
});
export type SearchDealersRequest = z.infer<typeof SearchDealersRequestSchema>;

export const SearchDealersResponseSchema = z.object({
	dealers: z.array(DealerSchema),
	count: z.number().int(),
});
export type SearchDealersResponse = z.infer<typeof SearchDealersResponseSchema>;

// ─── getDealer ────────────────────────────────────────────────────────────────────────────

export const GetDealerRequestSchema = z.object({
	dealerId: z.string().describe('The dealer ID to look up'),
});
export type GetDealerRequest = z.infer<typeof GetDealerRequestSchema>;

export const GetDealerResponseSchema = z.object({
	dealer: DealerSchema.nullable(),
});
export type GetDealerResponse = z.infer<typeof GetDealerResponseSchema>;
