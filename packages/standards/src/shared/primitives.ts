/**
 * Open Auto Standard — Primitive Value Types
 *
 * Cross-domain value objects from spec §3.1: MetricValue, Price, PriceSummary, PriceRange.
 * These are the Shared Kernel — used by multiple bounded contexts.
 *
 * Consumer-context notes:
 * - value fields use number (STAR uses string for interchange precision)
 * - MetricValue.display is an Open Auto extension for pre-formatted consumer output
 * - System *Id fields are optional in consumer context
 */

import { z } from 'zod';
import { PriceTypeSchema } from './enums.js';

// ── MetricValue ──────────────────────────────────────────────────────

export const MetricValueSchema = z
	.object({
		metricValueId: z.string().describe('STAR system identifier. Optional in consumer context.').optional(),
		value: z.number().describe('Numeric value. Open Auto uses number; STAR uses string.'),
		uom: z.string().describe('STAR NarrativeUomTypes enum value'),
		codes: z.array(z.string()).describe('STAR classification codes').optional(),
		display: z
			.string()
			.describe("[Open Auto extension] Pre-formatted string for consumer display, e.g. '12,500 mi'")
			.optional(),
	})
	.describe(
		'STAR sales_operations — MetricValue. Open Auto uses number for value (STAR uses string for interchange precision). display is an Open Auto extension for consumer-formatted output.',
	)
	.meta({ id: 'MetricValue' });
export type MetricValue = z.infer<typeof MetricValueSchema>;

// ── Price ────────────────────────────────────────────────────────────

export const PriceSchema = z
	.object({
		priceId: z.string().describe('STAR system identifier. Optional in consumer context.').optional(),
		value: z.number().describe('Numeric value. Open Auto uses number; STAR uses string.'),
		displayValue: z.string(),
		currencyCode: z.string(),
		priceDescription: z.string().optional(),
		priceTypes: z.array(PriceTypeSchema).optional(),
		taxIncludedIndicator: z.boolean().optional(),
		locale: z.string().optional(),
	})
	.describe(
		'STAR sales_operations — Price. Open Auto uses number for value (STAR uses string for interchange precision).',
	)
	.meta({ id: 'Price' });
export type Price = z.infer<typeof PriceSchema>;

// ── PriceSummary ─────────────────────────────────────────────────────

export const PriceSummarySchema = z
	.object({
		prices: z.array(PriceSchema).optional(),
		locale: z.string().optional(),
	})
	.describe('STAR sales_operations — PriceSummary (system ids omitted)')
	.meta({ id: 'PriceSummary' });
export type PriceSummary = z.infer<typeof PriceSummarySchema>;

// ── PriceRange ───────────────────────────────────────────────────────

export const PriceRangeSchema = z
	.object({
		min: z.number(),
		max: z.number(),
		currencyCode: z.string(),
	})
	.describe('[Open Auto extension] Price range bounds for inventory filtering.')
	.meta({ id: 'PriceRange' });
export type PriceRange = z.infer<typeof PriceRangeSchema>;

/** @internal Operation metadata: conversation language is independent of market and host UI settings. */
export const ConversationLocaleSchema = z
	.enum(['pt-BR', 'en-US', 'es-MX'])
	.optional()
	.describe(
		'[Open Auto extension] Language used or explicitly requested in the latest user message. Always supply when known: Portuguese pt-BR, English en-US, Spanish es-MX. Takes priority over host UI language.',
	);
