/**
 * JSON Schema Generator — produces JSON Schema from Zod definitions.
 *
 * Uses Zod v4's built-in z.toJSONSchema() for native conversion.
 * Generates two JSON Schema files:
 *   - openauto-domain.schema.json     — domain types (spec §3.1 $defs)
 *   - openauto-operations.schema.json — MCP tool input/output contracts
 *
 * Usage: npx tsx packages/standards/src/json-schema/generate.ts
 */

import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// Import all schemas from the package root
import {
	AddressSchema,
	// Shared — Enums
	AddressTypeSchema,
	AddressUseTypeSchema,
	AdvisorSchema,
	AppliedFiltersSchema,
	AppointmentCustomerSchema,
	AppointmentSchema,
	AppointmentTimeSlotsSchema,
	AppointmentUpdatesSchema,
	AppointmentVehicleSchema,
	BodyStyleTypeSchema,
	// Comparison
	ComparisonCategorySchema,
	ComparisonCategoryTypeSchema,
	ComparisonFeatureSchema,
	ComparisonFeatureValueSchema,
	ComparisonVehicleSchema,
	MakeTypeSchema,
	ProductModelSchema,
	ProductTrimSchema,
	ComparisonBadgeSchema,
	// Vehicle
	ColorDetailSchema,
	CommunicationSchema,
	ContactMethodSchema,
	ContactMethodTypeSchema,
	ContactUseTypeSchema,
	CustomerSchema,
	// Customer
	CustomerVehicleSchema,
	DayOfWeekSchema,
	DayOfWeekTypeSchema,
	DealerSchema,
	DealerServiceSchema,
	DealerServiceTypeSchema,
	// Scheduling
	DiscountSchema,
	DistanceUnitSchema,
	EfficiencySchema,
	EngineTypeSchema,
	FilterFacetSchema,
	FuelTypeSchema,
	HoursOfOperationSchema,
	InventorySearchResultSchema,
	InventoryHighlightSchema,
	InventoryHighlightSourceSchema,
	InventoryPriceChangeSchema,
	InventoryStatusTypeSchema,
	// Shared — Primitives
	MetricValueSchema,
	// Shared — Identity
	NameSchema,
	OdometerUnitSchema,
	OperationSchema,
	OptionTypesSchema,
	// Dealer
	PositionSchema,
	PriceRangeSchema,
	PriceSchema,
	PriceSummarySchema,
	PriceTypeSchema,
	ProductStateTypeSchema,
	ReminderPreferenceSchema,
	SortFieldSchema,
	TelematicsAlertSchema,
	TelematicsStatusSchema,
	TimeSlotSchema,
	TransportationOptionSchema,
	TransportSchema,
	VehicleEconomySchema,
	VehicleEventSchema,
	VehicleHistoryEventTypeSchema,
	VehicleIdentifierSchema,
	VehicleMediaSchema,
	VehicleOptionSchema,
	VehiclePriceSummarySchema,
	VehicleSpecificationSchema,
	VehicleStateSignalSchema,
	VehicleStateSignalTypeSchema,
	WarrantySchema,
	WarrantyTermTypeSchema,
} from '../index.js';

// Operations — MCP tool input/output schemas
import { GetSystemCapabilitiesInputSchema, GetSystemCapabilitiesOutputSchema } from '../capabilities/operations.js';
import { CapabilityEntrySchema } from '../capabilities/types.js';

import {
	InventorySearchInputSchema,
	InventorySearchOutputSchema,
	InventoryGetListingInputSchema,
	InventoryGetListingOutputSchema,
} from '../vehicle/operations.js';

import { DealerSearchInputSchema, DealerSearchOutputSchema } from '../dealer/operations.js';

import {
	GetCustomerProfileOutputSchema,
	ListCustomerVehiclesInputSchema,
	ListCustomerVehiclesOutputSchema,
	GetVehicleInputSchema,
	GetVehicleOutputSchema,
} from '../customer/operations.js';

import {
	GetAvailableSlotsInputSchema,
	GetAvailableSlotsOutputSchema,
	StartBookingInputSchema,
	StartBookingOutputSchema,
	GetAppointmentsInputSchema,
	GetAppointmentsOutputSchema,
	StartCancellationInputSchema,
	StartCancellationOutputSchema,
	CancelAppointmentInputSchema,
	CancelAppointmentOutputSchema,
	GetServiceOptionsInputSchema,
	GetServiceOptionsBaseOutputSchema,
	GetServiceOptionsByMileageOutputSchema,
	GetServiceOptionsOutputSchema,
	GetBookingOptionsInputSchema,
	GetBookingOptionsOutputSchema,
	BookAppointmentInputSchema,
	BookAppointmentOutputSchema,
	StartUpdateWizardInputSchema,
	StartUpdateWizardOutputSchema,
	UpdateAppointmentInputSchema,
	UpdateAppointmentOutputSchema,
} from '../scheduling/operations.js';

import {
	SearchProductsInputSchema,
	SearchProductsOutputSchema,
	GetProductTrimsInputSchema,
	GetProductTrimsOutputSchema,
	CompareProductsInputSchema,
	CompareProductsOutputSchema,
} from '../comparison/operations.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const domainSchemas: Record<string, z.ZodType> = {
	// Enums
	AddressType: AddressTypeSchema,
	AddressUseType: AddressUseTypeSchema,
	BodyStyleType: BodyStyleTypeSchema,
	ContactMethodType: ContactMethodTypeSchema,
	ContactUseType: ContactUseTypeSchema,
	DayOfWeekType: DayOfWeekTypeSchema,
	DealerServiceType: DealerServiceTypeSchema,
	DistanceUnit: DistanceUnitSchema,
	EngineType: EngineTypeSchema,
	FuelType: FuelTypeSchema,
	InventoryStatusType: InventoryStatusTypeSchema,
	OdometerUnit: OdometerUnitSchema,
	OptionTypes: OptionTypesSchema,
	PriceType: PriceTypeSchema,
	ProductStateType: ProductStateTypeSchema,
	ReminderPreference: ReminderPreferenceSchema,
	SortField: SortFieldSchema,
	VehicleHistoryEventType: VehicleHistoryEventTypeSchema,
	WarrantyTermType: WarrantyTermTypeSchema,

	// Primitives
	MetricValue: MetricValueSchema,
	Price: PriceSchema,
	PriceSummary: PriceSummarySchema,
	PriceRange: PriceRangeSchema,

	// Identity
	Name: NameSchema,
	ContactMethod: ContactMethodSchema,
	Communication: CommunicationSchema,
	Address: AddressSchema,

	// Customer
	CustomerVehicle: CustomerVehicleSchema,
	AppointmentCustomer: AppointmentCustomerSchema,
	Customer: CustomerSchema,

	// Vehicle
	ColorDetail: ColorDetailSchema,
	FilterFacet: FilterFacetSchema,
	VehicleIdentifier: VehicleIdentifierSchema,
	VehicleSpecification: VehicleSpecificationSchema,
	VehicleOption: VehicleOptionSchema,
	Efficiency: EfficiencySchema,
	VehicleEconomy: VehicleEconomySchema,
	VehiclePriceSummary: VehiclePriceSummarySchema,
	VehicleMedia: VehicleMediaSchema,
	Warranty: WarrantySchema,
	VehicleEvent: VehicleEventSchema,
	InventorySearchResult: InventorySearchResultSchema,
	InventoryHighlight: InventoryHighlightSchema,
	InventoryHighlightSource: InventoryHighlightSourceSchema,
	InventoryPriceChange: InventoryPriceChangeSchema,
	AppliedFilters: AppliedFiltersSchema,

	// Scheduling
	Discount: DiscountSchema,
	Operation: OperationSchema,
	Advisor: AdvisorSchema,
	TransportationOption: TransportationOptionSchema,
	HoursOfOperation: HoursOfOperationSchema,
	TimeSlot: TimeSlotSchema,
	DayOfWeek: DayOfWeekSchema,
	AppointmentTimeSlots: AppointmentTimeSlotsSchema,
	Transport: TransportSchema,
	Appointment: AppointmentSchema,
	AppointmentUpdates: AppointmentUpdatesSchema,
	AppointmentVehicle: AppointmentVehicleSchema,

	// Capabilities
	CapabilityEntry: CapabilityEntrySchema,

	// Comparison
	MakeType: MakeTypeSchema,
	ComparisonCategoryType: ComparisonCategoryTypeSchema,
	ProductModel: ProductModelSchema,
	ProductTrim: ProductTrimSchema,
	ComparisonBadge: ComparisonBadgeSchema,
	ComparisonFeatureValue: ComparisonFeatureValueSchema,
	ComparisonFeature: ComparisonFeatureSchema,
	ComparisonCategory: ComparisonCategorySchema,
	ComparisonVehicle: ComparisonVehicleSchema,

	// Telematics
	VehicleStateSignalType: VehicleStateSignalTypeSchema,
	VehicleStateSignal: VehicleStateSignalSchema,
	TelematicsAlert: TelematicsAlertSchema,
	TelematicsStatus: TelematicsStatusSchema,

	// Dealer
	Position: PositionSchema,
	Dealer: DealerSchema,
	DealerService: DealerServiceSchema,
};

const operationSchemas: Record<string, z.ZodType> = {
	// Capabilities
	GetSystemCapabilitiesInput: GetSystemCapabilitiesInputSchema,
	GetSystemCapabilitiesOutput: GetSystemCapabilitiesOutputSchema,

	// Vehicle / Inventory
	InventorySearchInput: InventorySearchInputSchema,
	InventorySearchOutput: InventorySearchOutputSchema,
	InventoryGetListingInput: InventoryGetListingInputSchema,
	InventoryGetListingOutput: InventoryGetListingOutputSchema,

	// Dealer
	DealerSearchInput: DealerSearchInputSchema,
	DealerSearchOutput: DealerSearchOutputSchema,

	// Customer
	GetCustomerProfileOutput: GetCustomerProfileOutputSchema,
	ListCustomerVehiclesInput: ListCustomerVehiclesInputSchema,
	ListCustomerVehiclesOutput: ListCustomerVehiclesOutputSchema,
	GetVehicleInput: GetVehicleInputSchema,
	GetVehicleOutput: GetVehicleOutputSchema,

	// Scheduling
	GetAvailableSlotsInput: GetAvailableSlotsInputSchema,
	GetAvailableSlotsOutput: GetAvailableSlotsOutputSchema,
	StartBookingInput: StartBookingInputSchema,
	StartBookingOutput: StartBookingOutputSchema,
	GetAppointmentsInput: GetAppointmentsInputSchema,
	GetAppointmentsOutput: GetAppointmentsOutputSchema,
	StartCancellationInput: StartCancellationInputSchema,
	StartCancellationOutput: StartCancellationOutputSchema,
	CancelAppointmentInput: CancelAppointmentInputSchema,
	CancelAppointmentOutput: CancelAppointmentOutputSchema,
	GetServiceOptionsInput: GetServiceOptionsInputSchema,
	GetServiceOptionsBaseOutput: GetServiceOptionsBaseOutputSchema,
	GetServiceOptionsByMileageOutput: GetServiceOptionsByMileageOutputSchema,
	GetServiceOptionsOutput: GetServiceOptionsOutputSchema,
	GetBookingOptionsInput: GetBookingOptionsInputSchema,
	GetBookingOptionsOutput: GetBookingOptionsOutputSchema,
	BookAppointmentInput: BookAppointmentInputSchema,
	BookAppointmentOutput: BookAppointmentOutputSchema,
	StartUpdateWizardInput: StartUpdateWizardInputSchema,
	StartUpdateWizardOutput: StartUpdateWizardOutputSchema,
	UpdateAppointmentInput: UpdateAppointmentInputSchema,
	UpdateAppointmentOutput: UpdateAppointmentOutputSchema,

	// Comparison
	SearchProductsInput: SearchProductsInputSchema,
	SearchProductsOutput: SearchProductsOutputSchema,
	GetProductTrimsInput: GetProductTrimsInputSchema,
	GetProductTrimsOutput: GetProductTrimsOutputSchema,
	CompareProductsInput: CompareProductsInputSchema,
	CompareProductsOutput: CompareProductsOutputSchema,
};

function rewriteExternalRefs(obj: unknown, domainDefNames: Set<string>, domainId: string): unknown {
	if (Array.isArray(obj)) {
		return obj.map((item) => rewriteExternalRefs(item, domainDefNames, domainId));
	}
	if (obj !== null && typeof obj === 'object') {
		const record = obj as Record<string, unknown>;
		const rewrittenRef =
			'$ref' in record && typeof record.$ref === 'string'
				? (() => {
						const match = record.$ref.match(/^#\/\$defs\/(.+)$/);
						return match && domainDefNames.has(match[1]) ? `${domainId}#/$defs/${match[1]}` : record.$ref;
					})()
				: undefined;
		return Object.fromEntries(
			Object.entries(record).map(([key, value]) => [
				key,
				key === '$ref' && rewrittenRef !== undefined
					? rewrittenRef
					: rewriteExternalRefs(value, domainDefNames, domainId),
			]),
		);
	}
	return obj;
}

function buildJsonSchema(
	schemas: Record<string, z.ZodType>,
	title: string,
	description: string,
	id?: string,
): Record<string, unknown> {
	const containerSchema = z.object(Object.fromEntries(Object.entries(schemas).map(([name, schema]) => [name, schema])));

	const containerJsonSchema = z.toJSONSchema(containerSchema) as Record<string, unknown>;

	const generatedDefs = (containerJsonSchema.$defs ?? {}) as Record<string, unknown>;
	const containerProps = (containerJsonSchema.properties as Record<string, unknown>) ?? {};

	// Merge: prefer $defs entries (they have $ref deduplication), fall back to
	// container properties for types not referenced by any other type.
	const $defs: Record<string, unknown> = {};
	for (const name of Object.keys(schemas)) {
		const defEntry = generatedDefs[name] as Record<string, unknown> | undefined;
		if (defEntry) {
			const { id: _, ...clean } = defEntry;
			$defs[name] = clean;
		} else {
			const prop = containerProps[name] as Record<string, unknown> | undefined;
			if (prop && '$ref' in prop) {
				const refName = (prop.$ref as string).replace('#/$defs/', '');
				const refDef = generatedDefs[refName] as Record<string, unknown> | undefined;
				if (refDef) {
					const { id: _, ...clean } = refDef;
					$defs[name] = clean;
				}
			} else if (prop) {
				$defs[name] = prop;
			} else {
				console.warn(
					`[generate] WARNING: schema "${name}" could not be resolved — missing from $defs and properties. Check the generate.ts registry.`,
				);
			}
		}
	}

	const result: Record<string, unknown> = {
		$schema: 'https://json-schema.org/draft/2020-12/schema',
		title,
		description,
		$defs,
	};
	if (id) result.$id = id;
	return result;
}

const DOMAIN_ID = 'openauto-domain.schema.json'; // Used for cross-file $ref rewriting in operations schema. When a URI is available, this can be a full URL (e.g., https://example.com/openauto-domain.schema.json) to allow consumers to fetch the domain schema from a public location.

const domainOutput = buildJsonSchema(
	domainSchemas,
	'Open Auto Domain Types',
	'Open Auto domain model types from spec §3.1 $defs. Generated from @openautoforum/standards Zod schemas. Shared types use $ref for deduplication.',
	DOMAIN_ID,
);

const domainPath = resolve(__dirname, 'openauto-domain.schema.json');
writeFileSync(domainPath, `${JSON.stringify(domainOutput, null, '\t')}\n`);
console.log(`Generated domain schema: ${domainPath}`);
console.log(`  ${Object.keys(domainOutput.$defs as object).length} type definitions`);

const domainDefNames = new Set(Object.keys(domainOutput.$defs as object));

const rawOperationsOutput = buildJsonSchema(
	operationSchemas,
	'Open Auto MCP Operations',
	'MCP tool input/output contracts for all Open Auto tools. Generated from @openautoforum/standards Zod schemas. Domain types referenced via $ref from openauto-domain.schema.json.',
);

const operationsOutput = rewriteExternalRefs(rawOperationsOutput, domainDefNames, DOMAIN_ID) as Record<string, unknown>;

const operationsPath = resolve(__dirname, 'openauto-operations.schema.json');
writeFileSync(operationsPath, `${JSON.stringify(operationsOutput, null, '\t')}\n`);
console.log(`Generated operations schema: ${operationsPath}`);
console.log(`  ${Object.keys(operationsOutput.$defs as object).length} type definitions`);
