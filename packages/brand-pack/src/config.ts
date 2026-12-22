import { InventoryHighlightSchema } from '@openautoforum/standards/vehicle';
import { InventoryPresentationSchema } from '@openautoforum/standards/vehicle/operations';
import { z } from 'zod';
import { isSupportedLocale, unsupportedLocaleMessage } from './locales.js';

export const PACK_API_VERSION = 1;

export const OpenAutoModuleSchema = z.enum(['serviceScheduler', 'inventory', 'productComparison']);
export type OpenAutoModule = z.infer<typeof OpenAutoModuleSchema>;

/** Key = BCP 47 locale. */
export const LocalizedSchema = z.record(z.string(), z.string());
export type Localized = z.infer<typeof LocalizedSchema>;

const code = InventoryHighlightSchema.shape.code;

/** Highlight policy (declarative data; no pack code or provider expressions are executed). Browser-safe. */
export const InventoryHighlightPolicySchema = z
	.object({
		enabled: z.boolean(),
		version: InventoryPresentationSchema.shape.policyVersion,
		availabilityMode: InventoryPresentationSchema.shape.availabilityMode,
		maxPrimaryHighlights: InventoryPresentationSchema.shape.maxPrimaryHighlights,
		maxSecondaryHighlights: InventoryPresentationSchema.shape.maxSecondaryHighlights,
		primaryOrder: z.array(code).max(12),
		secondaryOrder: z.array(code).max(12),
		allowedSources: z.array(InventoryHighlightSchema.shape.source.shape.kind).min(1),
		labels: z
			.record(
				code,
				z.object({
					label: InventoryHighlightSchema.shape.label,
					locale: InventoryHighlightSchema.shape.labelLocale,
				}),
			)
			.optional(),
	})
	.strict()
	.refine((policy) => {
		const codes = [...policy.primaryOrder, ...policy.secondaryOrder];
		return codes.length <= 12 && new Set(codes).size === codes.length;
	}, 'Highlight codes must be unique across placements, with at most 12 configured codes.');
export type InventoryHighlightPolicy = z.infer<typeof InventoryHighlightPolicySchema>;

const IconSchema = z.object({
	src: z.string(),
	mimeType: z.string().optional(),
	sizes: z.array(z.string()).optional(),
	theme: z.enum(['light', 'dark']).optional(),
});

const DistanceUnitSchema = z.enum(['mi', 'km']);

const SupportedLocaleSchema = z
	.string()
	.min(1)
	.refine(isSupportedLocale, { error: (issue) => unsupportedLocaleMessage(String(issue.input)) });

export const BrandPackConfigSchema = z
	.object({
		id: z.string().regex(/^[a-z0-9-]+$/),
		name: z.string().min(1),
		/** 'oem' = single-make manufacturer assistant; 'retailer' = independent multi-make retailer. */
		kind: z.enum(['oem', 'retailer']),
		modules: z.array(OpenAutoModuleSchema).min(1),
		/**
		 * Whether the pack serves customer-owned vehicle records. `false` leaves the customer profile but neither
		 * registers nor advertises get_customer_vehicles, get_vehicle_details or the vehicle-list widget, and rules out
		 * serviceScheduler (it books service for an owned vehicle).
		 */
		ownedVehicles: z.boolean().default(true),
		defaultLocale: SupportedLocaleSchema,
		locales: z.array(SupportedLocaleSchema).min(1),
		market: z.object({
			country: z.string().min(1),
			currency: z.string().min(1),
			distanceUnit: DistanceUnitSchema,
			odometerUnit: DistanceUnitSchema,
			timezone: z.string().min(1),
		}),
		supportedCities: z.array(z.string()).default([]),
		imageOrigins: z.array(z.url()).default([]),
		inventoryHighlights: InventoryHighlightPolicySchema.optional(),
		inventorySnapshot: z.object({ asOf: z.string(), listingHost: z.string() }).optional(),
		homeDeliveryCountry: z.literal('US').optional(),
		/** Displayable make portfolio. Only meaningful for kind: 'retailer'. */
		makes: z.array(z.string()).optional(),
		notices: z
			.object({
				oauth: LocalizedSchema.optional(),
				widget: LocalizedSchema.optional(),
				inventory: LocalizedSchema.optional(),
				simulatedInventory: LocalizedSchema.optional(),
			})
			.default({}),
		policy: z
			.object({
				productCatalogConstraint: z.record(z.string(), z.unknown()).optional(),
				applyCatalogConstraintToInventory: z.boolean().default(false),
				/** 'byProductState' is read as LIST for retailers. */
				inventoryPriceType: z.enum(['byProductState', 'LIST', 'MSRP', 'RETAIL']).default('byProductState'),
				instructions: z
					.object({
						all: z.string().optional(),
						inventory: z.string().optional(),
						serviceScheduler: z.string().optional(),
						productComparison: z.string().optional(),
					})
					.optional(),
			})
			.default({ applyCatalogConstraintToInventory: false, inventoryPriceType: 'byProductState' }),
		server: z.object({
			name: z.string().min(1),
			title: z.string().min(1),
			description: z.string(),
			websiteUrl: z.string().optional(),
			icons: z.array(IconSchema).optional(),
		}),
		theme: z.object({
			primaryColor: z.string(),
			accentColor: z.string(),
			logoUrl: z.string().optional(),
			logoAltText: z.string().optional(),
			css: z.object({
				light: z.record(z.string(), z.string()),
				dark: z.record(z.string(), z.string()),
			}),
		}),
	})
	.refine((config) => config.locales.includes(config.defaultLocale), {
		path: ['defaultLocale'],
		message: 'defaultLocale must be included in locales',
	})
	.refine((config) => config.ownedVehicles || !config.modules.includes('serviceScheduler'), {
		path: ['ownedVehicles'],
		message: 'serviceScheduler requires owned-vehicle data (ownedVehicles: true)',
	});

export type BrandPackConfigInput = z.input<typeof BrandPackConfigSchema>;
export type BrandPackConfig = z.output<typeof BrandPackConfigSchema>;
