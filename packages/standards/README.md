# @openautoforum/standards

Canonical domain model for automotive retail platforms, aligned with STAR Standards.

This package is the **Published Language** for the Open Auto ecosystem. It defines the shared vocabulary — as Zod schemas with inferred TypeScript types — that the Open Auto server, brand packs and other integrations use to exchange data. The root and bounded-context paths (`@openautoforum/standards`, `@openautoforum/standards/dealer`, etc.) expose domain types. MCP operation schemas (tool input/output contracts) are exposed through dedicated `/operations` sub-paths (e.g., `@openautoforum/standards/scheduling/operations`). Generated JSON Schemas (`openauto-domain.schema.json` and `openauto-operations.schema.json`) are the language-agnostic distributables for non-TypeScript consumers.

**Standards:** STAR Automotive Domain Model, STAR Service Schedule Booking API v2.0.0

## Installation

```bash
pnpm add @openautoforum/standards
```

Zod v4 is a peer dependency:

```bash
pnpm add zod
```

## Quick Start

```typescript
import { OperationSchema, type Operation } from '@openautoforum/standards';

// Validate data
const result = OperationSchema.safeParse(data);

// TypeScript type (inferred from schema)
const op: Operation = {
  opCodeID: 'OIL_CHANGE',
  serviceOperationsDescription: 'Full synthetic oil change',
  price: 89.99,
};
```

Import from a specific bounded context:

```typescript
import { DealerSchema } from '@openautoforum/standards/dealer';
import { AppointmentSchema } from '@openautoforum/standards/scheduling';
```

MCP operation schemas are imported from dedicated `/operations` sub-paths:

```typescript
import { InventorySearchInputSchema } from '@openautoforum/standards/vehicle/operations';
import { CompareProductsOutputSchema } from '@openautoforum/standards/comparison/operations';
```

## Bounded Contexts

Types are organized by domain following DDD bounded context patterns.

### shared/

Cross-domain types used by multiple contexts.

| Type | STAR Source | Description |
|---|---|---|
| `MetricValue` | sales_operations | Measured value with unit of measure (uom). Value as `number` — see [Extensions](#open-auto-extensions) |
| `Price` | sales_operations | Priced value with currency and display formatting. Value as `number` — see [Extensions](#open-auto-extensions) |
| `PriceSummary` | sales_operations | Collection of prices with locale |
| `PriceRange` | *Open Auto extension* | Min/max bounds for inventory filtering |
| `Name` | Service Booking API | Person name (firstName/prefix simplified to single strings from STAR arrays) |
| `ContactMethod` | Service Booking API | Contact channel with type, value, and consent |
| `Communication` | Service Booking API | Language preference |
| `Address` | Service Booking API | Postal/physical address |

**Enums (19):** `ContactMethodType`, `ContactUseType`, `AddressUseType`, `AddressType`, `OdometerUnit`, `DistanceUnit`, `DayOfWeekType`, `ReminderPreference`, `PriceType`, `ProductStateType`, `InventoryStatusType`, `BodyStyleType`, `FuelType`, `EngineType`, `OptionTypes`, `WarrantyTermType`, `VehicleHistoryEventType`, `SortField`, `DealerServiceType`

### customer/

| Type | STAR Source | Description |
|---|---|---|
| `CustomerVehicle` | *Open Auto extension* | Customer-facing vehicle view combining VehicleIdentifier fields with `isPrimary` flag |
| `AppointmentCustomer` | *Open Auto type* | Input variant of Customer for appointment requests. Identifier is server-assigned, so not required on input |
| `Customer` | Service Booking API | Full customer profile with contact methods, addresses, communication preferences |

### vehicle/

Draws from STAR `sales_operations` and `inventory_vehicle` modules.

| Type | STAR Source | Description |
|---|---|---|
| `VehicleIdentifier` | sales_operations | Core vehicle identity (VIN, stock number, make/model/year) |
| `VehicleSpecification` | sales_operations | Consumer-relevant subset with flat, typed fields designed for direct cross-vehicle comparison. Commercial vehicle fields omitted |
| `VehicleOption` | sales_operations | Vehicle option/accessory with pricing |
| `Efficiency` | sales_operations | Fuel efficiency ratings (city/highway/combined). `unit` field is an Open Auto extension |
| `VehicleEconomy` | sales_operations | Fuel economy by fuel type |
| `VehiclePriceSummary` | sales_operations | Named price point for a vehicle (dealer-facing flags omitted) |
| `VehicleMedia` | sales_operations | Vehicle image/media reference |
| `Warranty` | sales_operations (projection) | Consumer-facing warranty subset (STAR nests warrantyCoverages/warrantyTerms; simplified) |
| `VehicleEvent` | sales_operations | Vehicle history event (service, accident, ownership) |
| `ColorDetail` | sales_operations | Exterior/interior color with OEM and marketing names |
| `FilterFacet` | *Open Auto extension* | Search facet for inventory filtering |
| `InventorySearchResult` | *Open Auto extension* | Composite projection for search result card rendering |
| `InventoryHighlightSource` | *Open Auto extension* | Provider, rule or simulated demo provenance and validity |
| `InventoryPriceChange` | *Open Auto extension* | Comparable listing prices with an explicit price basis |
| `InventoryHighlight` | *Open Auto extension* | Namespaced listing highlight, category, label and evidence |
| `AppliedFilters` | *Open Auto extension* | Echo of applied search filters for UI state management |

### scheduling/

Draws from STAR `Service Booking API` module.

| Type | STAR Source | Description |
|---|---|---|
| `Operation` | Service Booking API | Service operation with `opCodeID` and pricing |
| `Discount` | Service Booking API | Discount applied to a service operation |
| `Advisor` | Service Booking API | Service advisor with contact details |
| `TransportationOption` | Service Booking API | Customer transportation option during service (loaner, valet, etc.) |
| `HoursOfOperation` | Service Booking API | Dealer operating hours for a day |
| `TimeSlot` | Service Booking API | Individual bookable time slot |
| `DayOfWeek` | Service Booking API | Calendar day with availability and time slots |
| `AppointmentTimeSlots` | Service Booking API | Available time slots response with dealer details |
| `Transport` | Service Booking API | Selected transportation for an appointment |
| `Appointment` | Service Booking API | Booked service appointment |
| `AppointmentVehicle` | *Open Auto type* | Input variant of Vehicle for appointment requests (simplified from STAR Vehicle) |

### telematics/

Vehicle state signals and service-due status from connected car platforms.

| Type | STAR Source | Description |
|---|---|---|
| `VehicleStateSignalType` | *Open Auto type* | Enum of vehicle state signal types inspired by COVESA VSS v6.0 |
| `VehicleStateSignal` | *Open Auto type* | Single vehicle state signal with severity and current reading |
| `TelematicsAlert` | *Open Auto type* | Alert grouping related vehicle state signals |
| `TelematicsStatus` | *Open Auto type* | Overall telematics status including service-due state and alerts |

### dealer/

Draws from STAR `party_identity` and Service Scheduling `DealerDetails`.

| Type | STAR Source | Description |
|---|---|---|
| `Position` | inventory_vehicle | Geo coordinates (latitude/longitude as `number` — STAR uses strings) |
| `Dealer` | *Open Auto type* | Consumer-facing dealer view. Fields sourced from STAR DealerDetails; extensions for `position` and `distance` |
| `DealerService` | party_identity | Dealer service capability (service center, sales, etc.) |

## STAR Standards Alignment

Open Auto follows STAR Standards naming and structure. Where consumer context requires a simpler or more ergonomic representation, the divergence is documented below and marked `[Open Auto extension]` in the JSON Schema descriptions.

### Domain-Level Alignment

**Inventory:**

| Aspect | Approach |
|---|---|
| Vehicle identity | `VehicleIdentifier` — subset of STAR fields |
| Vehicle specs | `VehicleSpecification` — consumer-relevant subset (commercial vehicle fields omitted) |
| Pricing | `PriceType` subset of STAR enum; `Price` consumer subset (tax/cost internals omitted) |
| Inventory lifecycle | `InventoryStatusType`, `ProductStateType` — verbatim from STAR |
| Search | Extended — faceted search options |
| Geo | Extended — distance/position pattern |

**Service Scheduling:**

| Aspect | Approach |
|---|---|
| Types | `Operation`, `Advisor`, `Transport`, `Customer`, `Address` — verbatim from STAR |
| Infrastructure | `api-version`, `countrycode`, `locale`, `brand`, `requestId` are STAR-required parameters resolved by the server at runtime. They do not appear in the domain types. |

### Open Auto Extensions

These types and field-level divergences have no direct STAR source:

**Types with no STAR source:** `SortField`, `DistanceUnit`, `FilterFacet`, `AppliedFilters`, `InventorySearchResult`, `InventoryHighlightSource`, `InventoryPriceChange`, `InventoryHighlight`, `PriceRange`, `CustomerVehicle`, `AppointmentCustomer`, `AppointmentVehicle`

**Field-level divergences:**

| Field | STAR | Open Auto | Rationale |
|---|---|---|---|
| `MetricValue.value` | `string` | `number` | Consumer context — avoids parse overhead for client agents |
| `MetricValue.display` | *(not in STAR)* | `string` | Pre-formatted consumer display string (e.g., "12,500 mi") |
| `Price.value` | `string` | `number` | Same as MetricValue — consumer context |
| `Position.latitude/longitude` | `string` | `number` | Client agent compatibility for map rendering |
| `Dealer.zip` | `number` | `string` | Zip/postal codes are identifiers, not numeric values |
| `Name.firstName/prefix` | `array` | `string` | Simplified to single strings for consumer context |
| `Operation.price` | `number` | `number` | Bare number per STAR service spec. Intentionally not the richer `Price` type used in inventory — service follows STAR verbatim |

Individual field-level extensions within STAR-sourced types (e.g., `Appointment.dealerName`, `Appointment.estimatedTotal`, `Customer.preferredDealerId`, `Customer.timezone`) are documented in the `.describe()` annotations in the source files and flow through to the JSON Schema `"description"` fields.

## JSON Schema

The generated files are the language-agnostic distributables for non-TypeScript consumers:

- **`openauto-domain.schema.json`** — domain types only (`$defs` with `$ref` deduplication). Every type and field carries a `description` with STAR provenance annotations.
- **`openauto-operations.schema.json`** — MCP tool input/output contracts. Cross-references domain types via `$ref` (`openauto-domain.schema.json#/$defs/TypeName`).

**Generate:**

```bash
pnpm --filter @openautoforum/standards generate:json-schema
```

**Output:** `src/json-schema/openauto-domain.schema.json` and `src/json-schema/openauto-operations.schema.json`

**CI enforcement:** The CI workflow regenerates the JSON Schema and fails if the committed files differ (`git diff --exit-code packages/standards/src/json-schema`). If you change a Zod schema, regenerate and commit the result. Never edit the generated files by hand.

**Flow:**

```
Zod schemas (source of truth)  → z.toJSONSchema()        → openauto-domain.schema.json (distributable)
  .describe() annotations      →                         → "description" fields in JSON Schema
  .meta({ id })                →                         → $ref / $defs deduplication

MCP operation contracts        → z.toJSONSchema()        → openauto-operations.schema.json (distributable)
  (customer/vehicle/dealer/      + rewriteExternalRefs()   cross-file $ref → openauto-domain.schema.json
   scheduling/telematics/
   comparison)
```

## References

- **STAR Automotive Domain Model** — Field naming, type structures, enum values. Modules referenced: `sales_operations`, `inventory_vehicle`, `party_identity`
- **STAR Service Schedule Booking API v2.0.0** — Service scheduling types: Operation, Advisor, Transport, Appointment, Customer, Address
