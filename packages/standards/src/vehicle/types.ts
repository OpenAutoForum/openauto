/**
 * Open Auto Standard — Vehicle / Inventory Bounded Context (domain types)
 *
 * Vehicle and inventory types from spec §3.1.
 * Separated from contracts.ts to avoid a circular import (contracts.ts imports AppliedFiltersSchema).
 * System *Id fields are optional in consumer context.
 */

import { z } from 'zod';
import { DealerSchema } from '../dealer/index.js';
import {
	BodyStyleTypeSchema,
	EngineTypeSchema,
	FuelTypeSchema,
	InventoryStatusTypeSchema,
	MetricValueSchema,
	OptionTypesSchema,
	PriceSchema,
	PriceSummarySchema,
	ProductStateTypeSchema,
	VehicleHistoryEventTypeSchema,
	WarrantyTermTypeSchema,
} from '../shared/index.js';

export const ColorDetailSchema = z
	.object({
		colorDetailId: z.string().describe('STAR system identifier. Optional in consumer context.').optional(),
		colorCode: z.string().optional(),
		descColor: z.string().optional(),
		oemName: z.string().optional(),
		marketingName: z.string().optional(),
		dealerColor: z.string().optional(),
	})
	.describe('STAR sales_operations — ColorDetail')
	.meta({ id: 'ColorDetail' });
export type ColorDetail = z.infer<typeof ColorDetailSchema>;

export const FilterFacetSchema = z
	.object({
		id: z.string(),
		name: z.string(),
		count: z.number().int(),
	})
	.describe('[Open Auto extension] Search facet for inventory filtering.')
	.meta({ id: 'FilterFacet' });
export type FilterFacet = z.infer<typeof FilterFacetSchema>;

export const VehicleIdentifierSchema = z
	.object({
		vehicleIdentifierId: z.string().describe('STAR system identifier. Optional in consumer context.').optional(),
		vin: z.string(),
		stockNumber: z.string(),
		make: z.string(),
		model: z.string(),
		modelYear: z.string(),
		trim: z.string().optional(),
		modelCode: z.string().optional(),
		oemModelCode: z.string().optional(),
		brand: z.string().optional(),
		oemName: z.string().optional(),
		modelDescription: z.string().optional(),
		odometer: MetricValueSchema.optional(),
	})
	.describe('STAR sales_operations — VehicleIdentifier (system key fields omitted)')
	.meta({ id: 'VehicleIdentifier' });
export type VehicleIdentifier = z.infer<typeof VehicleIdentifierSchema>;

export const VehicleSpecificationSchema = z
	.object({
		bodyStyle: z.string().optional(),
		vehicleBodyStyleType: BodyStyleTypeSchema.optional(),
		doorsCount: z.string().optional(),
		driveTrain: z.string().optional(),
		transmission: z.string().optional(),
		engineTypeDescription: z.string().optional(),
		engineType: EngineTypeSchema.optional(),
		fuelType: FuelTypeSchema.optional(),
		marketingDescription: z.string().optional(),
		vehicleFuelCapacity: z.string().optional(),
		powerTrain: z.string().optional(),
		horsePower: z.string().optional(),
		torque: z.string().optional(),
		cylinderCount: z.string().optional(),
		seatingCapacity: z.string().optional(),
		wheelBase: z.string().optional(),
		grossVehicleWeight: MetricValueSchema.optional(),
		towingCapacity: MetricValueSchema.optional(),
		exteriorColor: ColorDetailSchema.optional(),
		interiorColor: ColorDetailSchema.optional(),
	})
	.describe(
		'STAR sales_operations — VehicleSpecification. Consumer-relevant subset with flat, typed fields designed for direct cross-vehicle comparison. Commercial vehicle fields omitted.',
	)
	.meta({ id: 'VehicleSpecification' });
export type VehicleSpecification = z.infer<typeof VehicleSpecificationSchema>;

export const VehicleOptionSchema = z
	.object({
		vehicleOptionId: z.string().describe('STAR system identifier. Optional in consumer context.').optional(),
		optionName: z.string(),
		optionLongName: z.string().optional(),
		optionCode: z.string().optional(),
		optionType: OptionTypesSchema.optional(),
		manufacturerName: z.string().optional(),
		shortDescription: z.string().optional(),
		priceSummary: PriceSummarySchema.optional(),
	})
	.describe('STAR sales_operations — VehicleOption')
	.meta({ id: 'VehicleOption' });
export type VehicleOption = z.infer<typeof VehicleOptionSchema>;

export const EfficiencySchema = z
	.object({
		city: z.string().optional(),
		highway: z.string().optional(),
		combined: z.string().optional(),
		unit: z.string().describe('[Open Auto extension] Unit of measurement').optional(),
	})
	.describe('STAR sales_operations — Efficiency. unit is [Open Auto extension].')
	.meta({ id: 'Efficiency' });
export type Efficiency = z.infer<typeof EfficiencySchema>;

export const VehicleEconomySchema = z
	.object({
		vehicleEconomyId: z.string().describe('STAR system identifier. Optional in consumer context.').optional(),
		fuelType: FuelTypeSchema.optional(),
		efficiency: EfficiencySchema.optional(),
	})
	.describe('STAR sales_operations — VehicleEconomy')
	.meta({ id: 'VehicleEconomy' });
export type VehicleEconomy = z.infer<typeof VehicleEconomySchema>;

export const VehiclePriceSummarySchema = z
	.object({
		vehiclePriceSummaryId: z.string().describe('STAR system identifier. Optional in consumer context.').optional(),
		vehiclePriceName: z.string().optional(),
		price: PriceSchema.optional(),
		priceCode: z.string().optional(),
	})
	.describe('STAR sales_operations — VehiclePriceSummary (dealer-facing flags omitted)')
	.meta({ id: 'VehiclePriceSummary' });
export type VehiclePriceSummary = z.infer<typeof VehiclePriceSummarySchema>;

export const VehicleMediaSchema = z
	.object({
		mediaId: z.string().describe('STAR system identifier. Optional in consumer context.').optional(),
		vehicleMediaKey: z.string(),
		mediaHref: z.string().url(),
		mediaName: z.string().optional(),
	})
	.describe('STAR sales_operations — VehicleMedia')
	.meta({ id: 'VehicleMedia' });
export type VehicleMedia = z.infer<typeof VehicleMediaSchema>;

export const WarrantySchema = z
	.object({
		warrantyId: z.string().describe('STAR system identifier. Optional in consumer context.').optional(),
		warrantyKey: z.string(),
		warrantyType: WarrantyTermTypeSchema.optional(),
		description: z.string().optional(),
		expirationDate: z.string().optional(),
		endMileage: z.string().optional(),
	})
	.describe(
		'[Open Auto projection] Consumer-facing subset of STAR sales_operations Warranty. STAR defines nested warrantyCoverages[] and warrantyTerms[].',
	)
	.meta({ id: 'Warranty' });
export type Warranty = z.infer<typeof WarrantySchema>;

export const VehicleEventSchema = z
	.object({
		vehicleEventId: z.string().describe('STAR system identifier. Optional in consumer context.').optional(),
		vehicleEventType: VehicleHistoryEventTypeSchema.optional(),
		eventSource: z.string().optional(),
		eventDetail: z.string().optional(),
		occurrenceDateTime: z.string().optional(),
		odometer: MetricValueSchema.optional(),
	})
	.describe('STAR sales_operations — VehicleEvent (consumer-relevant subset)')
	.meta({ id: 'VehicleEvent' });
export type VehicleEvent = z.infer<typeof VehicleEventSchema>;

export const InventoryHighlightSourceSchema = z
	.object({
		kind: z.enum(['PROVIDER', 'RULE', 'DEMO']),
		sourceId: z.string().min(1).max(120),
		ruleVersion: z.string().max(80).optional(),
		observedAt: z.iso.datetime().optional(),
		snapshotDate: z.iso.date().optional(),
		expiresAt: z.iso.datetime().optional(),
	})
	.describe(
		'[Open Auto extension] Provenance of a listing highlight. DEMO identifies simulated merchandising, never a provider claim.',
	)
	.meta({ id: 'InventoryHighlightSource' });
export type InventoryHighlightSource = z.infer<typeof InventoryHighlightSourceSchema>;

export const InventoryPriceChangeSchema = z
	.object({
		currentPrice: PriceSchema,
		previousPrice: PriceSchema,
		comparisonBasis: z.enum(['LISTING_PRICE', 'LISTING_PRICE_WITH_FEES']),
		changedAt: z.iso.datetime().optional(),
	})
	.describe(
		'[Open Auto extension] Comparable current and previous listing prices. Does not replace the current asking price.',
	)
	.meta({ id: 'InventoryPriceChange' });
export type InventoryPriceChange = z.infer<typeof InventoryPriceChangeSchema>;

export const InventoryHighlightSchema = z
	.object({
		code: z
			.string()
			.max(80)
			.regex(/^[A-Z][A-Z0-9_]*(?::[A-Z][A-Z0-9_]*)?$/),
		label: z.string().min(1).max(80).regex(/\S/),
		labelLocale: z.string().min(2).max(35),
		labelOverride: z
			.boolean()
			.optional()
			.describe(
				'[Open Auto extension] Preserve an explicitly configured client label instead of a built-in code translation.',
			),
		category: z.enum(['COMMERCIAL', 'CERTIFICATION', 'POWERTRAIN']),
		source: InventoryHighlightSourceSchema,
		priceChange: InventoryPriceChangeSchema.optional(),
	})
	.describe(
		'[Open Auto extension] Evidence-backed listing highlight. Codes may use a client namespace; ordering is resolved by the server.',
	)
	.meta({ id: 'InventoryHighlight' });
export type InventoryHighlight = z.infer<typeof InventoryHighlightSchema>;

export const InventorySearchResultSchema = z
	.object({
		vehicleKey: z.string(),
		vin: z.string().optional(),
		stockNumber: z.string(),
		modelYear: z.string(),
		make: z.string(),
		model: z.string(),
		trim: z.string(),
		productState: ProductStateTypeSchema,
		inventoryStatus: InventoryStatusTypeSchema,
		odometer: MetricValueSchema.optional(),
		driveTrain: z.string().optional(),
		transmission: z.string().optional(),
		engineTypeDescription: z.string().optional(),
		fuelType: FuelTypeSchema.optional(),
		exteriorColor: ColorDetailSchema.optional(),
		interiorColor: ColorDetailSchema.optional(),
		price: PriceSummarySchema.optional(),
		primaryImageHref: z.string().url().optional(),
		imageHrefs: z.array(z.string().url()).optional(),
		dealer: DealerSchema.optional(),
		bodyStyle: z
			.string()
			.describe('[Open Auto extension] Body style for filtering and card display, e.g. SUV, Sedan, Wagon.')
			.optional(),
		features: z
			.array(z.string())
			.describe('[Open Auto extension] Notable equipment and feature keywords for search and display.')
			.optional(),
		availableDate: z.string().optional(),
		highlights: z.array(InventoryHighlightSchema).max(12).optional(),
	})
	.describe('[Open Auto extension] Composite projection of STAR Vehicle fields for search result card rendering.')
	.meta({ id: 'InventorySearchResult' });
export type InventorySearchResult = z.infer<typeof InventorySearchResultSchema>;

export const AppliedFiltersSchema = z
	.object({
		models: z.array(z.string()).optional(),
		modelYears: z.array(z.string()).optional(),
		trims: z.array(z.string()).optional(),
		bodyStyles: z.array(BodyStyleTypeSchema).optional(),
		fuelTypes: z.array(FuelTypeSchema).optional(),
		driveTrains: z.array(z.string()).optional(),
		transmissions: z.array(z.string()).optional(),
		exteriorColors: z.array(z.string()).optional(),
		interiorColors: z.array(z.string()).optional(),
		productStates: z.array(ProductStateTypeSchema).optional(),
		inventoryStatuses: z.array(InventoryStatusTypeSchema).optional(),
		makes: z.array(z.string()).optional(),
		minPrice: z.number().optional(),
		maxPrice: z.number().optional(),
		postalCode: z.string().optional(),
		maxDistance: z.number().optional(),
	})
	.describe('[Open Auto extension] Echo of applied search filters for UI state management.')
	.meta({ id: 'AppliedFilters' });
export type AppliedFilters = z.infer<typeof AppliedFiltersSchema>;
