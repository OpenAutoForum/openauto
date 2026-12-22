/**
 * search_products, get_product_trims, and compare_products Tools
 *
 * Discovery and comparison tools for the vehicle comparison domain.
 *
 * Data source: the active pack's catalog provider (provider-native Catalog* types).
 * Translation: inline toXxx() mappers convert Catalog types to @openautoforum/standards types.
 * Conforms to the current comparison operation contracts.
 */

import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/server';
import type { CatalogFeatures, CatalogModel, CatalogVersion } from '@openautoforum/brand-pack';
import type {
	BodyStyleType,
	ComparisonCategory,
	ComparisonCategoryType,
	ComparisonFeature,
	ComparisonVehicle,
	MakeType,
	ProductModel,
	ProductTrim,
} from '@openautoforum/standards/comparison';
import { BodyStyleTypeSchema } from '@openautoforum/standards/comparison';
import type {
	CompareProductsInput,
	GetProductTrimsInput,
	SearchProductsInput,
} from '@openautoforum/standards/comparison/operations';
import {
	CompareProductsInputSchema,
	CompareProductsOutputSchema,
	GetProductTrimsInputSchema,
	GetProductTrimsOutputSchema,
	SearchProductsInputSchema,
	SearchProductsOutputSchema,
} from '@openautoforum/standards/comparison/operations';
import { createMCPErrorResponse, ERROR_CODES } from '../lib/errors.js';
import { createLogger } from '../lib/logger.js';
import { resolvePackAssetUrl } from '../lib/pack-asset-url.js';
import { buildProductCatalogConstraint, withCatalogPhotoGuidance } from '../lib/posture.js';
import { resolveRequestLocale, withConversationLocale } from '../lib/request-context.js';
import { noauthMeta } from '../lib/security-schemes.js';
import { getPackConfig, requireProvider } from '../pack/active-pack.js';
import { getTemplateUri } from '../widgets/meta.js';

const logger = createLogger('comparison');

/* ============================================
   Translation helpers — catalog → standards
   ============================================ */

// Maps known catalog display names that don't match the BodyStyleType enum directly.
// This list covers the values observed in demo fixtures. When integrating
// live catalog data, add new entries here for any bodyStyleName values that fail
// BodyStyleTypeSchema.safeParse (they will silently return undefined and be dropped
// from bodyStyles[], causing bodyStyles filter misses).
const BODY_STYLE_OVERRIDES: Record<string, string> = {
	SPORT_UTILITY_VEHICLE: 'SUV',
	'SUV-CROSSOVER': 'CROSSOVER',
};

function mapBodyStyle(name: string | null): BodyStyleType | undefined {
	if (!name) return undefined;
	const normalized = name.toUpperCase().replace(/\s+/g, '_');
	const result = BodyStyleTypeSchema.safeParse(BODY_STYLE_OVERRIDES[normalized] ?? normalized);
	return result.success ? result.data : undefined;
}

// modelRows: all comparisonModels rows for a single model name (one row per year+bodyStyle combo).
// versions: comparisonVersions rows for the same model name — used only for pricing enrichment.
//
// Callers must ensure versions contains at least one priced entry (msrp != null) before calling.
// Models with no priced versions should be excluded at the call site:
//   minMSRP is required and non-nullable in ProductModelSchema, so returning 0 would be
//   misleading to the LLM (implies a free car) and null would fail Zod validation at exit.
function toProductModel(modelRows: CatalogModel[], versions: CatalogVersion[]): ProductModel {
	const firstRow = modelRows[0];

	// modelYears and bodyStyles aggregate over model rows — one row per (year, bodyStyle) combo.
	// This is more complete than aggregating over versions: comparisonModels captures all
	// year+bodyStyle combos from the provider's model catalog, while comparisonVersions
	// only contains trim-level data that may not cover every body style variant.
	const modelYears = [...new Set(modelRows.map((r) => r.modelYear))].sort((a, b) => a - b);

	const bodyStyles = [
		...new Set(modelRows.map((r) => mapBodyStyle(r.bodyStyleName)).filter((bs): bs is BodyStyleType => bs != null)),
	];

	// Pricing comes from versions — CatalogModel has no MSRP field.
	const msrps = versions.map((v) => v.msrp).filter((m): m is number => m != null);

	return {
		make: firstRow.make as MakeType,
		modelName: firstRow.model,
		urlModelName: firstRow.model.toLowerCase().replace(/\s+/g, '-'),
		modelYears,
		bodyStyles,
		minMSRP: Math.min(...msrps),
		...(msrps.length > 1 && { maxMSRP: Math.max(...msrps) }),
		// engineTypes and fuelTypes omitted — enrichment not yet populated
	};
}

function toProductTrim(version: CatalogVersion & { msrp: number }, imageUrl: string | undefined): ProductTrim {
	return {
		vehicleId: String(version.vehicleId), // 15-digit int → string: prevent JSON precision loss
		uid: String(version.uid),
		make: version.make as MakeType,
		modelName: version.model,
		modelYear: Number(version.modelYear), // CatalogVersion.modelYear is string — convert to number
		trimName: version.trimName,
		versionName: version.versionName,
		msrp: version.msrp,
		...(version.invoice != null && { invoice: version.invoice }),
		...(version.delivery != null && { delivery: version.delivery }),
		...(version.drivenWheels != null && {
			drivenWheels: version.drivenWheels,
		}),
		...(version.transmissionType != null && {
			transmissionType: version.transmissionType,
		}),
		...(version.fuelEconCity != null && {
			fuelEconCity: version.fuelEconCity,
		}),
		...(version.fuelEconHwy != null && { fuelEconHwy: version.fuelEconHwy }),
		...(version.numberOfDoors != null && {
			numberOfDoors: version.numberOfDoors,
		}),
		...(version.bodyStyleName != null && {
			bodyStyleName: version.bodyStyleName,
		}),
		...(imageUrl != null && { imageUrl }),
		...(version.headerDescription != null && {
			headerDescription: version.headerDescription,
		}),
	};
}

/* ============================================
   compare_products helpers
   ============================================ */

const CATEGORY_MAP: Record<string, ComparisonCategoryType> = {
	General: 'general',
	'Comfort & Convenience': 'comfort',
	Dimensions: 'dimensions',
	Engine: 'engine',
	Exterior: 'exterior',
	'Fuel Economy': 'fuelEconomy',
	'Hybrid & Electric': 'hybrid',
	Infotainment: 'infotainment',
	Interior: 'interior',
	Pricing: 'pricing',
	'Safety & Driver Assist': 'safety',
	Suspension: 'suspension',
	Transmission: 'transmission',
	Warranty: 'warranty',
};

const DEFAULT_FOCUS_CATEGORIES: ComparisonCategoryType[] = ['engine', 'transmission', 'fuelEconomy', 'safety'];

function toComparisonVehicle(
	version: CatalogVersion,
	imageUrl: string | undefined,
	badge: string | undefined,
): ComparisonVehicle {
	return {
		vehicleId: String(version.vehicleId),
		make: version.make as MakeType,
		model: version.model,
		modelYear: Number(version.modelYear),
		trimName: version.trimName,
		...(version.versionName && { versionName: version.versionName }),
		msrp: version.msrp ?? 0,
		...(imageUrl != null && { imageUrl }),
		...(badge != null && { badge }),
	};
}

function buildCategories(vehicleIds: string[], vehicleFeatures: CatalogFeatures): ComparisonCategory[] {
	// Step 1 — fetch features per vehicle
	const featuresByVehicle = vehicleIds.map((id) => ({
		vehicleId: id,
		features: vehicleFeatures[Number(id)] ?? [],
	}));

	// Step 2 — group by catalog category name, then by feature name
	// Map: categoryName → { categoryId, features: Map<featureName, Map<vehicleId, content>> }
	const categoryMap = new Map<
		string,
		{
			categoryId: number;
			featureMap: Map<string, Map<string, string>>;
		}
	>();

	for (const { vehicleId, features } of featuresByVehicle) {
		for (const f of features) {
			let cat = categoryMap.get(f.category);
			if (!cat) {
				cat = { categoryId: f.categoryId, featureMap: new Map() };
				categoryMap.set(f.category, cat);
			}
			let valueMap = cat.featureMap.get(f.feature);
			if (!valueMap) {
				valueMap = new Map();
				cat.featureMap.set(f.feature, valueMap);
			}
			valueMap.set(vehicleId, f.content);
		}
	}

	// Step 3 — transform to ComparisonCategory[]
	const categories: ComparisonCategory[] = [];
	for (const [categoryName, { categoryId, featureMap }] of categoryMap) {
		const slug = CATEGORY_MAP[categoryName];
		if (!slug) continue;

		const features: ComparisonFeature[] = [];
		for (const [featureName, valueMap] of featureMap) {
			const values = vehicleIds
				.map((id) => {
					const content = valueMap.get(id);
					return content != null ? { vehicleId: id, content } : null;
				})
				.filter((v): v is { vehicleId: string; content: string } => v !== null);

			if (values.length > 0) {
				features.push({ feature: featureName, values });
			}
		}

		if (features.length > 0) {
			categories.push({
				categoryId: String(categoryId),
				category: slug,
				features,
			});
		}
	}

	return categories;
}

/* ============================================
   Tool registration
   ============================================ */

export function registerComparisonTools(server: McpServer): void {
	/* ── search_products ─────────────────────────────────────────── */

	registerAppTool(
		server,
		'search_products',
		{
			title: 'Search Products',
			description:
				'Returns the general model lineup for a given make with summary specifications for catalog research and model name resolution before get_product_trims. This is general catalog data, not proof of listing availability. Follow the selected tenant shopping scope before broadening research.',
			inputSchema: SearchProductsInputSchema,
			outputSchema: SearchProductsOutputSchema,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...noauthMeta()._meta,
				ui: { visibility: ['model'] as const },
				'openai/toolInvocation/invoking': 'Searching products...',
				'openai/toolInvocation/invoked': 'Product search complete.',
			},
		},
		async (input: SearchProductsInput, extra) => {
			const locale = resolveRequestLocale(withConversationLocale(extra, input.conversationLocale));
			logger.info({ input }, 'search_products invoked');

			try {
				const catalog = requireProvider('catalog');
				const [comparisonModels, comparisonVersions] = await Promise.all([catalog.models(), catalog.versions()]);
				// comparisonModels is the primary catalog: one row per (model, year, bodyStyle) combo.
				// comparisonVersions is enrichment only: used solely for pricing (minMSRP/maxMSRP).
				const makeModelRows = comparisonModels.filter((m) => m.make.toLowerCase() === input.make.toLowerCase());
				const makeVersions = comparisonVersions.filter((v) => v.make.toLowerCase() === input.make.toLowerCase());

				const uniqueModelNames = [...new Set(makeModelRows.map((r) => r.model))];

				let models: ProductModel[] = uniqueModelNames
					.map((modelName) => {
						const modelRows = makeModelRows.filter((r) => r.model === modelName);
						const modelVersions = makeVersions.filter((v) => v.model === modelName);
						// Skip models with no priced versions: minMSRP is required and
						// non-nullable in ProductModelSchema, so returning 0 would be misleading
						// to the LLM (implies a free car) and null would fail Zod validation at exit.
						const pricedVersions = modelVersions.filter((v) => v.msrp != null);
						if (pricedVersions.length === 0) return null;
						return toProductModel(modelRows, modelVersions);
					})
					.filter((m): m is ProductModel => m !== null);

				const filterYear = input.modelYear;
				if (filterYear != null) {
					models = models.filter((m) => m.modelYears.includes(filterYear));
				}

				const filterBodyStyles = input.bodyStyles;
				if (filterBodyStyles && filterBodyStyles.length > 0) {
					models = models.filter((m) => filterBodyStyles.some((bs) => m.bodyStyles.includes(bs)));
				}

				if (input.minPrice != null || input.maxPrice != null) {
					const modelNamesInRange = new Set(
						makeVersions
							.filter((v) => {
								if (v.msrp == null) return false;
								if (input.minPrice != null && v.msrp < input.minPrice) return false;
								if (input.maxPrice != null && v.msrp > input.maxPrice) return false;
								return true;
							})
							.map((v) => v.model),
					);
					models = models.filter((m) => modelNamesInRange.has(m.modelName));
				}

				logger.info({ make: input.make, modelCount: models.length }, 'search_products completed');

				const summary = `Found ${models.length} models from ${input.make}.`;

				const catalogConstraint = buildProductCatalogConstraint(getPackConfig());
				const SYSTEM_CONSTRAINT = withCatalogPhotoGuidance(
					models.length === 0
						? {
								...catalogConstraint,
								noResults: true,
								shouldSay: ['the requested make may not have data available, or the filters are too narrow'],
								nextBestActions: ['try with fewer filters', 'confirm the make name is correct'],
							}
						: catalogConstraint,
				);

				const structuredContent = SearchProductsOutputSchema.parse({
					conversationLocale: locale,
					make: input.make,
					models,
					SYSTEM_CONSTRAINT,
				});

				return {
					content: [{ type: 'text' as const, text: summary }],
					structuredContent,
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ error: errorMsg }, 'search_products failed');
				return createMCPErrorResponse(ERROR_CODES.SEARCH_FAILED, `Error searching products: ${errorMsg}`, { input });
			}
		},
	);

	/* ── get_product_trims ───────────────────────────────────────── */

	registerAppTool(
		server,
		'get_product_trims',
		{
			title: 'Get Product Trims',
			description:
				'Returns available trims for a specific model with vehicleId values needed to call compare_products, and for resolving owned vehicle trims to data provider IDs. Retrieve exact make names from the MakeType enum in the input schema.',
			inputSchema: GetProductTrimsInputSchema,
			outputSchema: GetProductTrimsOutputSchema,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...noauthMeta()._meta,
				ui: { visibility: ['model'] as const },
				'openai/toolInvocation/invoking': 'Loading trims...',
				'openai/toolInvocation/invoked': 'Trims loaded.',
			},
		},
		async (input: GetProductTrimsInput, extra) => {
			const locale = resolveRequestLocale(withConversationLocale(extra, input.conversationLocale));
			logger.info({ input }, 'get_product_trims invoked');

			try {
				const catalog = requireProvider('catalog');
				const [comparisonVersions, comparisonImageUrls] = await Promise.all([catalog.versions(), catalog.imageUrls()]);
				const versions = comparisonVersions.filter(
					(v) =>
						v.make.toLowerCase() === input.make.toLowerCase() && v.model.toLowerCase() === input.model.toLowerCase(),
				);

				if (versions.length === 0) {
					const SYSTEM_CONSTRAINT = withCatalogPhotoGuidance({
						noResults: true,
						shouldSay: ['no trims found for the requested model'],
						nextBestActions: ['confirm model name via search_products', 'confirm the make name is correct'],
					});

					// modelYear is omitted when no versions were found: there is no year to
					// resolve, and GetProductTrimsOutputSchema.modelYear is optional for this case.
					const structuredContent = GetProductTrimsOutputSchema.parse({
						conversationLocale: locale,
						make: input.make,
						model: input.model,
						...(input.modelYear != null && { modelYear: input.modelYear }),
						trims: [],
						SYSTEM_CONSTRAINT,
					});

					return {
						content: [
							{
								type: 'text' as const,
								text: `Found 0 trims for the ${input.make} ${input.model}.`,
							},
						],
						structuredContent,
					};
				}

				const resolvedYear = input.modelYear ?? Math.max(...versions.map((v) => Number(v.modelYear)));

				const yearVersions = versions.filter((v) => Number(v.modelYear) === resolvedYear);

				const trimmableVersions = yearVersions.filter((v) => v.msrp != null);

				const trims: ProductTrim[] = trimmableVersions.map((v) =>
					toProductTrim(v as CatalogVersion & { msrp: number }, resolvePackAssetUrl(comparisonImageUrls[v.vehicleId])),
				);

				logger.info(
					{
						make: input.make,
						model: input.model,
						resolvedYear,
						trimCount: trims.length,
					},
					'get_product_trims completed',
				);

				const summary = `Found ${trims.length} trims for the ${resolvedYear} ${input.make} ${input.model}.`;

				const SYSTEM_CONSTRAINT = withCatalogPhotoGuidance(
					trims.length === 0
						? {
								noResults: true,
								shouldSay: ['no trims found for the requested model and year'],
								nextBestActions: [
									'retry without specifying modelYear to get the latest year',
									'confirm model name via search_products',
								],
							}
						: buildProductCatalogConstraint(getPackConfig()),
				);

				const structuredContent = GetProductTrimsOutputSchema.parse({
					conversationLocale: locale,
					make: input.make,
					model: input.model,
					modelYear: resolvedYear,
					trims,
					SYSTEM_CONSTRAINT,
				});

				return {
					content: [{ type: 'text' as const, text: summary }],
					structuredContent,
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ error: errorMsg }, 'get_product_trims failed');
				return createMCPErrorResponse(ERROR_CODES.LOOKUP_FAILED, `Error fetching product trims: ${errorMsg}`, {
					input,
				});
			}
		},
	);

	/* ── compare_products ────────────────────────────────────────── */

	registerAppTool(
		server,
		'compare_products',
		{
			title: 'Compare Products',
			description:
				'Returns a categorized feature-by-feature comparison of 2–5 vehicles and renders a visual comparison widget. Requires vehicleId values from get_product_trims. Compare vehicles available in the configured catalog; regional demos may contain only the selected make. The LLM provides focusCategories to control which spec dimensions the widget highlights in card summaries. If the user\'s interaction doesn\'t specifically translate to any categories, use the default: ["engine", "transmission", "fuelEconomy", "safety"] in this order. Badges are used to label each vehicle\'s positioning relative to the user\'s stated needs, and the LLM should always provide them when relevant. Both focusCategories and badges are passed through by the server to structuredContent for widget rendering.',
			inputSchema: CompareProductsInputSchema,
			outputSchema: CompareProductsOutputSchema,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...noauthMeta()._meta,
				ui: {
					visibility: ['model', 'app'] as const,
					resourceUri: getTemplateUri('product-comparison'),
				},
				'openai/toolInvocation/invoking': 'Comparing vehicles...',
				'openai/toolInvocation/invoked': 'Comparison ready.',
			},
		},
		async (input: CompareProductsInput, extra) => {
			const locale = resolveRequestLocale(withConversationLocale(extra, input.conversationLocale));
			logger.info({ input }, 'compare_products invoked');

			try {
				const catalog = requireProvider('catalog');
				const [comparisonVersions, comparisonImageUrls, vehicleFeatures] = await Promise.all([
					catalog.versions(),
					catalog.imageUrls(),
					catalog.features(locale),
				]);
				const unresolvedIds: string[] = [];
				const versions = input.vehicleIds.map((id) => {
					const version = comparisonVersions.find((v) => String(v.vehicleId) === id);
					if (!version) unresolvedIds.push(id);
					return version;
				});

				if (unresolvedIds.length > 0) {
					return {
						content: [
							{
								type: 'text' as const,
								text: `Could not resolve vehicleId(s): ${unresolvedIds.join(', ')}. Use get_product_trims to obtain valid vehicleId values.`,
							},
						],
						structuredContent: CompareProductsOutputSchema.parse({
							vehicles: [],
							categories: [],
							focusCategories: input.focusCategories ?? DEFAULT_FOCUS_CATEGORIES,
							SYSTEM_CONSTRAINT: withCatalogPhotoGuidance({
								unresolvedVehicleIds: unresolvedIds,
								shouldSay: [
									'one or more vehicleId values could not be resolved — call get_product_trims to obtain valid vehicleId values before retrying',
								],
							}),
						}),
					};
				}

				const vehicles: ComparisonVehicle[] = (versions as CatalogVersion[]).map((version) =>
					toComparisonVehicle(
						version,
						resolvePackAssetUrl(comparisonImageUrls[version.vehicleId]),
						input.badges?.find((b) => b.vehicleId === String(version.vehicleId))?.label,
					),
				);

				const categories: ComparisonCategory[] = buildCategories(input.vehicleIds, vehicleFeatures);

				const focusCategories: ComparisonCategoryType[] = input.focusCategories ?? DEFAULT_FOCUS_CATEGORIES;

				logger.info(
					{
						vehicleCount: vehicles.length,
						categoryCount: categories.length,
						focusCategories,
					},
					'compare_products completed',
				);

				const SYSTEM_CONSTRAINT = withCatalogPhotoGuidance({
					...buildProductCatalogConstraint(getPackConfig()),
					widgetRendersComparisonCards: true,
					doNotRepeatWidgetContent: true,
					doNotSay: [
						"line-by-line restatement of each vehicle's specs already shown in the widget",
						'MSRP or feature values repeated for every card',
					],
					shouldSay: [
						'a brief narrative analysis of the key differences between the vehicles',
						"a bottom-line recommendation based on the user's stated needs",
					],
				});

				const structuredContent = CompareProductsOutputSchema.parse({
					conversationLocale: locale,
					vehicles,
					categories,
					focusCategories,
					SYSTEM_CONSTRAINT,
				});

				return {
					content: [
						{
							type: 'text' as const,
							text: `Comparison ready for ${vehicles.length} vehicles. See the visual above.`,
						},
					],
					structuredContent,
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ error: errorMsg }, 'compare_products failed');
				return createMCPErrorResponse(ERROR_CODES.LOOKUP_FAILED, `Error comparing products: ${errorMsg}`, { input });
			}
		},
	);
}
