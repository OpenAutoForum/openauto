/**
 * Vehicle Comparison — Operation Contracts
 *
 * Input and output envelope schemas for comparison tool operations
 * as defined by the current comparison MCP operation surface.
 *
 * These are transport-agnostic operation contracts — they define
 * what goes in and what comes out, independent of MCP, REST, or
 * any other protocol.
 *
 * @internal — no .meta({ id }) needed per AGENTS.md
 * NOTE: Input schemas use .describe() because they are consumed
 * by an LLM (ChatGPT) as MCP tool schemas. Descriptions improve conformance.
 */

import { z } from 'zod';
import { BodyStyleTypeSchema } from '../shared/index.js';
import { ConversationLocaleSchema } from '../shared/primitives.js';
import {
	ComparisonBadgeSchema,
	ComparisonCategorySchema,
	ComparisonCategoryTypeSchema,
	ComparisonVehicleSchema,
	MakeTypeSchema,
	ProductModelSchema,
	ProductTrimSchema,
} from './types.js';

// ── search_products ──────────────────────────────────────────────────

export const SearchProductsInputSchema = z
	.object({
		conversationLocale: ConversationLocaleSchema,
		make: MakeTypeSchema.describe('Vehicle make to browse. Any non-empty make name.'),
		bodyStyles: z.array(BodyStyleTypeSchema).optional().describe('Filter models by body style, e.g. ["SUV", "SEDAN"].'),
		minPrice: z
			.number()
			.optional()
			.describe('Minimum reference price in the configured catalog currency (e.g. BRL or USD), e.g. 30000.'),
		maxPrice: z
			.number()
			.optional()
			.describe('Maximum reference price in the configured catalog currency (e.g. BRL or USD), e.g. 70000.'),
		modelYear: z.number().int().optional().describe('Filter to a specific model year, e.g. 2025.'),
	})
	.strict();

export type SearchProductsInput = z.infer<typeof SearchProductsInputSchema>;

export const SearchProductsOutputSchema = z.object({
	conversationLocale: ConversationLocaleSchema,
	make: MakeTypeSchema,
	models: z.array(ProductModelSchema),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type SearchProductsOutput = z.infer<typeof SearchProductsOutputSchema>;

// ── get_product_trims ────────────────────────────────────────────────

export const GetProductTrimsInputSchema = z
	.object({
		conversationLocale: ConversationLocaleSchema,
		make: MakeTypeSchema.describe('Vehicle make. Any non-empty make name.'),
		model: z.string().describe('Model name from search_products response, e.g. "Model A", "Model B".'),
		modelYear: z.number().int().optional().describe('Defaults to current model year if omitted.'),
	})
	.strict();

export type GetProductTrimsInput = z.infer<typeof GetProductTrimsInputSchema>;

export const GetProductTrimsOutputSchema = z.object({
	conversationLocale: ConversationLocaleSchema,
	make: MakeTypeSchema,
	model: z.string(),
	modelYear: z
		.number()
		.int()
		.optional()
		.describe('Resolved model year. Absent when no matching versions were found (no year could be resolved).'),
	trims: z.array(ProductTrimSchema),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type GetProductTrimsOutput = z.infer<typeof GetProductTrimsOutputSchema>;

// ── compare_products ─────────────────────────────────────────────────

export const CompareProductsInputSchema = z
	.object({
		conversationLocale: ConversationLocaleSchema,
		vehicleIds: z
			.array(z.string())
			.min(2)
			.max(5)
			.describe('Vehicle IDs from get_product_trims responses. Minimum 2, maximum 5 vehicles.'),
		focusCategories: z
			.array(ComparisonCategoryTypeSchema)
			.max(4)
			.optional()
			.describe(
				'Categories to highlight in widget card summary, selected based on user intent. Widget falls back to defaults (engine, transmission, fuelEconomy, safety) if omitted.',
			),
		badges: z
			.array(ComparisonBadgeSchema)
			.optional()
			.describe(
				'3–5 word positioning label per vehicle, preferably starting with "Best for" (e.g. "Best for towing"). Highlights each vehicle\'s strength relative to user\'s stated needs. Omit if no specific user angle.',
			),
	})
	.strict();

export type CompareProductsInput = z.infer<typeof CompareProductsInputSchema>;

export const CompareProductsOutputSchema = z.object({
	conversationLocale: ConversationLocaleSchema,
	vehicles: z.array(ComparisonVehicleSchema),
	categories: z.array(ComparisonCategorySchema),
	focusCategories: z
		.array(ComparisonCategoryTypeSchema)
		.describe(
			'Active focus categories — LLM-provided input or server default [engine, transmission, fuelEconomy, safety].',
		),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type CompareProductsOutput = z.infer<typeof CompareProductsOutputSchema>;
