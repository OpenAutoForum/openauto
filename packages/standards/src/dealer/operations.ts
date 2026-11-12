/**
 * Dealer — Operation Contracts
 *
 * Input and output envelope schemas for dealer tool operations
 * as defined by the current dealer MCP operation surface.
 *
 * These are transport-agnostic operation contracts — they define
 * what goes in and what comes out, independent of MCP, REST, or
 * any other protocol.
 *
 * @internal — no .meta({ id }) needed per AGENTS.md
 * NOTE: DealerSearchInputSchema uses .describe() because it is consumed
 * by an LLM (ChatGPT) as an MCP tool schema. Descriptions improve conformance.
 */

import { z } from 'zod';
import { ConversationLocaleSchema } from '../shared/index.js';
import { DealerSchema } from './types.js';

// ── search_dealers ─────────────────────────────────────────────────────

export const DealerSearchInputSchema = z
	.object({
		conversationLocale: ConversationLocaleSchema,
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
	})
	.strict();

export type DealerSearchInput = z.infer<typeof DealerSearchInputSchema>;

export const DealerSearchOutputSchema = z.object({
	conversationLocale: ConversationLocaleSchema,
	dealers: z.array(DealerSchema),
	count: z.number().int(),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type DealerSearchOutput = z.infer<typeof DealerSearchOutputSchema>;
