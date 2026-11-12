/**
 * Open Auto Standard — Enum Definitions
 *
 * All enum types from MCP Gateway Design Spec v0.5.0 §3.1 $defs.
 * STAR Standard field naming applied throughout.
 *
 * Each schema is tagged with .meta({ id }) to enable $ref generation
 * in the JSON Schema output via z.toJSONSchema().
 */

import { z } from 'zod';

// ── Contact & Address ────────────────────────────────────────────────

export const ContactMethodTypeSchema = z
	.enum(['phone', 'email', 'mail', 'pager', 'url', 'sms', 'other'])
	.meta({ id: 'ContactMethodType' });
export type ContactMethodType = z.infer<typeof ContactMethodTypeSchema>;

export const ContactUseTypeSchema = z.enum(['home', 'work', 'mobile', 'other']).meta({ id: 'ContactUseType' });
export type ContactUseType = z.infer<typeof ContactUseTypeSchema>;

export const AddressUseTypeSchema = z
	.enum(['home', 'work', 'billing', 'shipping', 'other'])
	.meta({ id: 'AddressUseType' });
export type AddressUseType = z.infer<typeof AddressUseTypeSchema>;

export const AddressTypeSchema = z.enum(['postal', 'physical', 'both']).meta({ id: 'AddressType' });
export type AddressType = z.infer<typeof AddressTypeSchema>;

// ── Measurement ──────────────────────────────────────────────────────

export const OdometerUnitSchema = z.enum(['mi', 'km']).meta({ id: 'OdometerUnit' });
export type OdometerUnit = z.infer<typeof OdometerUnitSchema>;

export const DistanceUnitSchema = z.enum(['MILES', 'KILOMETERS']).meta({ id: 'DistanceUnit' });
export type DistanceUnit = z.infer<typeof DistanceUnitSchema>;

// ── Scheduling ───────────────────────────────────────────────────────

export const DayOfWeekTypeSchema = z
	.enum(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])
	.meta({ id: 'DayOfWeekType' });
export type DayOfWeekType = z.infer<typeof DayOfWeekTypeSchema>;

export const ReminderPreferenceSchema = z.enum(['text', 'email']).meta({ id: 'ReminderPreference' });
export type ReminderPreference = z.infer<typeof ReminderPreferenceSchema>;

// ── Pricing ──────────────────────────────────────────────────────────

export const PriceTypeSchema = z
	.enum([
		'MSRP',
		'BASE_MSRP',
		'TOTAL_MSRP',
		'TOTAL_OPTION_MSRP',
		'ADJUSTED_MSRP',
		'DEALER_COST',
		'TOTAL_DEALER_COST',
		'RETAIL',
		'WHOLESALE',
		'LIST',
		'NET_SALE',
		'GROSS_SALE',
		'DISCOUNT_TOTAL',
		'REBATE_TOTAL',
		'FEE_TOTAL',
		'TAX_TOTAL',
		'TRADE_IN_TOTAL',
		'TRADE_IN_EQUITY_TOTAL',
		'RESIDUAL_VALUE',
		'FREIGHT_CHARGE',
		'TOTAL',
		'OTHER',
	])
	.meta({ id: 'PriceType' });
export type PriceType = z.infer<typeof PriceTypeSchema>;

// ── Vehicle / Inventory ──────────────────────────────────────────────

export const ProductStateTypeSchema = z
	.enum([
		'NEW',
		'USED',
		'REFURBISHED',
		'CERTIFIED',
		'DEMO',
		'RENTAL',
		'IN_TRANSIT',
		'DISCONTINUED',
		'ARCHIVED',
		'CUSTOMER_OWNED',
		'PARTNER_OWNED',
		'THIRD_PARTY_OWNED',
		'COMPANY_OWNED',
		'UNKNOWN',
	])
	.meta({ id: 'ProductStateType' });
export type ProductStateType = z.infer<typeof ProductStateTypeSchema>;

export const InventoryStatusTypeSchema = z
	.enum([
		'AVAILABLE',
		'RESERVED',
		'ON_HOLD',
		'SALES_HOLD',
		'PRE_SOLD',
		'SERVICE_HOLD',
		'RECALL_HOLD',
		'IN_TRANSIT',
		'RECEIVED',
		'STOCKED_IN',
		'ON_ORDER',
		'PREPARATION',
		'SOLD',
		'WHOLESALE',
		'ON_DEALER_LOT',
		'ON_CENTRAL_LOT',
		'ASSIGNED_BY_MANUFACTURER',
		'DAMAGED',
		'UNAVAILABLE',
		'RETURNED',
		'DISPOSAL',
		'UNKNOWN',
	])
	.meta({ id: 'InventoryStatusType' });
export type InventoryStatusType = z.infer<typeof InventoryStatusTypeSchema>;

export const BodyStyleTypeSchema = z
	.enum([
		'COUPE',
		'SEDAN',
		'SPORTS',
		'WAGON',
		'HATCHBACK',
		'CONVERTIBLE',
		'CROSSOVER',
		'LUXURY',
		'SUV',
		'MINI_VAN',
		'TRUCK',
		'COMMERCIAL_VAN',
		'PASSENGER_VAN',
		'CARGO_VAN',
		'VAN',
		'BIKE',
		'SERVICE',
		'DUMP',
		'CONTRACTOR',
		'SPORTBACK',
		'OTHER',
		'UNKNOWN',
	])
	.meta({ id: 'BodyStyleType' });
export type BodyStyleType = z.infer<typeof BodyStyleTypeSchema>;

export const FuelTypeSchema = z
	.enum([
		'GASOLINE',
		'FLEX',
		'DIESEL',
		'BIO_DIESEL',
		'ETHANOL',
		'ELECTRIC',
		'HYDROGEN',
		'NATURAL_GAS',
		'PROPANE',
		'OTHER',
	])
	.describe('STAR fuel type; FLEX is an [Open Auto extension] for gasoline/ethanol flexible-fuel vehicles in Brazil.')
	.meta({ id: 'FuelType' });
export type FuelType = z.infer<typeof FuelTypeSchema>;

export const EngineTypeSchema = z.enum(['ICE', 'ELECTRIC', 'HYBRID', 'OTHER']).meta({ id: 'EngineType' });
export type EngineType = z.infer<typeof EngineTypeSchema>;

export const OptionTypesSchema = z
	.enum([
		'PARTS',
		'ACCESSORY',
		'EQUIPMENT',
		'PACKAGE_GOODS',
		'SERVICE_PLAN',
		'WARRANTY_PLAN',
		'SUBSCRIPTION',
		'SOFTWARE',
		'OTHER',
	])
	.meta({ id: 'OptionTypes' });
export type OptionTypes = z.infer<typeof OptionTypesSchema>;

export const WarrantyTermTypeSchema = z
	.enum(['BASE_WARRANTY', 'EXTENDED_WARRANTY', 'SERVICE_CONTRACT', 'LIMITED_WARRANTY', 'MAINTENANCE_PLAN', 'OTHER'])
	.meta({ id: 'WarrantyTermType' });
export type WarrantyTermType = z.infer<typeof WarrantyTermTypeSchema>;

export const VehicleHistoryEventTypeSchema = z
	.enum([
		'OWNER_HISTORY',
		'NEW_TITLE',
		'SALE',
		'MAJOR_ACCIDENT',
		'MINOR_ACCIDENT',
		'STRUCTURAL_DAMAGE',
		'TOTAL_LOSS',
		'MAINT_SERVICE',
		'RECALL_SERVICE',
		'REBUILD',
		'ODOMETER_CHECK',
		'ODOMETER_ROLLBACK',
		'OTHER',
		'UNKNOWN',
	])
	.meta({ id: 'VehicleHistoryEventType' });
export type VehicleHistoryEventType = z.infer<typeof VehicleHistoryEventTypeSchema>;

// ── Search / Sort ────────────────────────────────────────────────────

export const SortFieldSchema = z
	.enum(['DISTANCE', 'PRICE_ASC', 'PRICE_DESC', 'MODEL_YEAR', 'RELEVANCE'])
	.meta({ id: 'SortField' });
export type SortField = z.infer<typeof SortFieldSchema>;

// ── Dealer ───────────────────────────────────────────────────────────

export const DealerServiceTypeSchema = z
	.enum(['SERVICE_CENTER', 'SALES', 'CATEGORY', 'OEM'])
	.meta({ id: 'DealerServiceType' });
export type DealerServiceType = z.infer<typeof DealerServiceTypeSchema>;
