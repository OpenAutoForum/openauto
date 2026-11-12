/**
 * Open Auto Standard — Vehicle Comparison Bounded Context (domain types)
 *
 * Comparison domain types from spec §2.4.
 * All types are [Open Auto type] — no direct STAR equivalent for product catalog data.
 */

import { z } from 'zod';
import { BodyStyleTypeSchema, EngineTypeSchema, FuelTypeSchema } from '../shared/index.js';

// Re-export shared enums used by comparison domain consumers
export { BodyStyleTypeSchema };
export type { BodyStyleType } from '../shared/index.js';

// ── Comparison-domain enums ──────────────────────────────────────────

export const MakeTypeSchema = z
	.string()
	.min(1)
	.describe('[Open Auto type] Vehicle make identifier. Any non-empty make name is accepted (e.g. "Example Motors").')
	.meta({ id: 'MakeType' });
export type MakeType = z.infer<typeof MakeTypeSchema>;

export const ComparisonCategoryTypeSchema = z
	.enum([
		'general',
		'engine',
		'transmission',
		'fuelEconomy',
		'hybrid',
		'dimensions',
		'safety',
		'comfort',
		'interior',
		'exterior',
		'infotainment',
		'suspension',
		'warranty',
		'pricing',
	])
	.describe(
		'[Open Auto type] Vehicle feature categories for comparison. camelCase slugs normalized from provider display names (e.g. "Comfort & Convenience" → comfort). Used for focusCategories input on compare_products and as category identifiers in comparison responses.',
	)
	.meta({ id: 'ComparisonCategoryType' });
export type ComparisonCategoryType = z.infer<typeof ComparisonCategoryTypeSchema>;

// ── Domain object schemas ────────────────────────────────────────────

export const ProductModelSchema = z
	.object({
		make: MakeTypeSchema,
		modelName: z.string().describe('Display name e.g. "Model A".'),
		urlModelName: z
			.string()
			.describe('URL-safe model slug. Returned for reference; not used as input to other Open Auto tools.'),
		modelYears: z.array(z.number()).describe('Available model years, ascending. Aggregated from provider data.'),
		bodyStyles: z
			.array(BodyStyleTypeSchema)
			.describe('Available body styles. Server normalizes provider values to BodyStyleType enum.'),
		minMSRP: z.number().describe('Starting MSRP across all trims.'),
		maxMSRP: z
			.number()
			.optional()
			.describe('[ENRICHED] Highest MSRP across all trims. Requires fetching version-level data.'),
		engineTypes: z
			.array(EngineTypeSchema)
			.optional()
			.describe(
				'[ENRICHED] Available engine types (ICE, HYBRID, ELECTRIC). Requires aggregating from version-level features. Included despite enrichment cost because the scenario "what are the hybrid or electric options" must resolve in a single search_products call.',
			),
		fuelTypes: z
			.array(FuelTypeSchema)
			.optional()
			.describe('[ENRICHED] Available fuel types. Same sourcing as engineTypes.'),
		modelOverview: z.string().optional().describe('Editorial description of the model.'),
	})
	.describe(
		'[Open Auto type] Model-level catalog entry. Core fields sourced from vehicle data provider; enriched fields require server-side aggregation from version-level data. Server aggregates provider rows (one per model+year+bodyStyle) into a single ProductModel per model.',
	)
	.meta({ id: 'ProductModel' });
export type ProductModel = z.infer<typeof ProductModelSchema>;

export const ProductTrimSchema = z
	.object({
		vehicleId: z
			.string()
			.describe(
				'15-digit integer serialized as string to prevent JSON precision loss in JavaScript. Primary input for compare_products. Mutable — changes on order guide refresh.',
			),
		uid: z
			.string()
			.describe(
				'Stable vehicle identifier across order guide releases. For persistent mapping only, not used in API calls.',
			),
		make: MakeTypeSchema,
		modelName: z.string(),
		modelYear: z.number().int(),
		trimName: z.string(),
		versionName: z.string(),
		msrp: z.number().int(),
		invoice: z.number().int().optional(),
		delivery: z.number().int().optional(),
		drivenWheels: z.string().optional(),
		transmissionType: z.string().optional(),
		fuelEconCity: z.string().optional().describe('City fuel economy. String type to accommodate formatted values.'),
		fuelEconHwy: z.string().optional(),
		numberOfDoors: z.string().optional().describe('Provider types door count as string.'),
		bodyStyleName: z.string().optional(),
		imageUrl: z.string().url().optional().describe('Full S3 URL.'),
		headerDescription: z.string().optional(),
	})
	.describe(
		'[Open Auto type] Trim-level entry from vehicle data provider. Provides vehicleId for compare_products input.',
	)
	.meta({ id: 'ProductTrim' });
export type ProductTrim = z.infer<typeof ProductTrimSchema>;

export const ComparisonBadgeSchema = z
	.object({
		vehicleId: z.string(),
		label: z
			.string()
			.max(30)
			.describe(
				'3–5 word positioning label, preferably starting with "Best for" (e.g. "Best for families"). Highlights vehicle\'s primary strength relative to user needs.',
			),
	})
	.describe(
		'[Open Auto type] LLM-generated vehicle positioning label. Input to compare_products, passed through by server to structuredContent for widget rendering. Server performs no intelligence on this value.',
	)
	.meta({ id: 'ComparisonBadge' });
export type ComparisonBadge = z.infer<typeof ComparisonBadgeSchema>;

export const ComparisonFeatureValueSchema = z
	.object({
		vehicleId: z.string(),
		content: z.string(),
	})
	.describe("[Open Auto type] A single vehicle's value for a comparison feature.")
	.meta({ id: 'ComparisonFeatureValue' });
export type ComparisonFeatureValue = z.infer<typeof ComparisonFeatureValueSchema>;

export const ComparisonFeatureSchema = z
	.object({
		feature: z.string().describe('Feature name e.g. "Horsepower", "Seating capacity".'),
		values: z
			.array(ComparisonFeatureValueSchema)
			.describe('One entry per vehicle, in same order as structuredContent.vehicles[].'),
	})
	.describe('[Open Auto type] Single feature row in a comparison. Symmetric — no privileged vehicle.')
	.meta({ id: 'ComparisonFeature' });
export type ComparisonFeature = z.infer<typeof ComparisonFeatureSchema>;

export const ComparisonCategorySchema = z
	.object({
		categoryId: z.string().describe('Data provider category identifier.'),
		category: ComparisonCategoryTypeSchema,
		features: z.array(ComparisonFeatureSchema),
	})
	.describe(
		'[Open Auto type] Feature category in a vehicle comparison. The 13 canonical categories defined in ComparisonCategoryType are the complete contract — the server normalizes provider values to this set.',
	)
	.meta({ id: 'ComparisonCategory' });
export type ComparisonCategory = z.infer<typeof ComparisonCategorySchema>;

export const ComparisonVehicleSchema = z
	.object({
		vehicleId: z.string(),
		make: MakeTypeSchema,
		model: z.string(),
		modelYear: z.number().int(),
		trimName: z.string(),
		versionName: z.string().optional().describe('Full version name (e.g. "Touring 2.0T AWD").'),
		msrp: z.number().int(),
		invoice: z.number().int().optional().describe('Dealer invoice price.'),
		imageUrl: z.string().url().optional(),
		badge: z
			.string()
			.optional()
			.describe(
				'LLM-generated positioning label passed through from compare_products input badges[]. Omitted if not provided.',
			),
	})
	.describe(
		'[Open Auto type] Vehicle card data for the comparison widget. Assembled by server from version data + LLM-provided badge passthrough.',
	)
	.meta({ id: 'ComparisonVehicle' });
export type ComparisonVehicle = z.infer<typeof ComparisonVehicleSchema>;
