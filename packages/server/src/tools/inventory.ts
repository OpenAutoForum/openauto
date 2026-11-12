/**
 * search_inventory Tool
 *
 * Searches pack inventory with filtering, deterministic sorting, and bounded remote pagination.
 * Data source: the active pack's inventory provider, filtered + sorted in-handler.
 * Geo: explicit coordinates/ZIP → authenticated customer ZIP → host location.
 *
 * Input/output schemas imported from @openauto/standards operations.
 * Conforms to the current inventory search operation contract.
 */

import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { BrandPackConfig, Dealer as DealerRecord, InventoryVehicle } from '@openauto/brand-pack';
import type {
	AppliedFilters,
	Dealer,
	DistanceUnit,
	InventorySearchResult,
	PriceSummary,
	SortField,
} from '@openauto/standards';
import { BodyStyleTypeSchema } from '@openauto/standards';
import type {
	AvailableInventoryFilters,
	InventorySearchInput,
	InventorySearchOutput,
} from '@openauto/standards/vehicle/operations';
import { InventorySearchInputSchema, InventorySearchOutputSchema } from '@openauto/standards/vehicle/operations';
import { createMCPErrorResponse, ERROR_CODES } from '../lib/errors.js';
import { inventoryHighlightGuidance, resolveInventoryHighlights } from '../lib/inventory-highlights.js';
import { resolveInventoryLocation } from '../lib/inventory-location.js';
import { getLocaleConfig } from '../lib/locale-config.js';
import { createLogger } from '../lib/logger.js';
import { resolvePackAssetUrl } from '../lib/pack-asset-url.js';
import {
	buildInventoryConstraint,
	buildInventorySearchPurpose,
	buildInventorySearchScopeGuidance,
	buildProductCatalogConstraint,
	getInventoryPriceType,
} from '../lib/posture.js';
import { extractRequestContext, withConversationLocale } from '../lib/request-context.js';
import { noauthMeta, oauth2Meta } from '../lib/security-schemes.js';
import { getPackConfig, requireProvider } from '../pack/active-pack.js';
import { getTemplateUri } from '../widgets/meta.js';

const logger = createLogger('inventory');
const INVENTORY_PAGE_LIMIT = 30;

/* ============================================
   Geo helpers
   ============================================ */

const EARTH_RADIUS_MILES = 3959;
const KM_PER_MILE = 1.60934;

function toRadians(deg: number): number {
	return (deg * Math.PI) / 180;
}

function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
	const dLat = toRadians(lat2 - lat1);
	const dLng = toRadians(lng2 - lng1);
	const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
	return EARTH_RADIUS_MILES * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

interface GeoContext {
	latitude: number;
	longitude: number;
	maxDistance?: number;
	distanceUnit: DistanceUnit;
}

/**
 * Resolve geo context. Priority: explicit lat/lng → postalCode → customer ZIP → host location.
 *
 * NOTE: openai/userLocation is IP-based (server-side geolocation by OpenAI),
 * NOT the browser Geolocation API. Signed-in customers use their registered
 * US ZIP before this estimate; explicit locations always take precedence.
 *
 * DECISION: maxDistance is intentionally NOT defaulted here. When omitted,
 * all vehicles are returned sorted by distance with no radius cutoff. This
 * ensures demo users in unsupported cities (e.g. Charleston SC) always see
 * results rather than getting zero hits from a 50-mile default radius.
 * Mock dealers only exist in ~15 metro areas — a default cutoff would make
 * the demo unusable for most stakeholders. Revisit once more tools and
 * dealer coverage are in place.
 */
async function resolveGeoContext(
	input: InventorySearchInput,
	extra: Record<string, unknown>,
	defaultDistanceUnit: DistanceUnit,
): Promise<(GeoContext & { source: string; postalCode?: string }) | undefined> {
	const coords = await resolveInventoryLocation(input, extra);
	if (!coords) return undefined;

	return {
		...coords,
		maxDistance: input.maxDistance,
		distanceUnit: input.distanceUnit ?? defaultDistanceUnit,
	};
}

/* ============================================
   Filtering + sorting
   ============================================ */

type DealerFixture = DealerRecord;

/** Build a dealerId → Dealer lookup for geo distance calculation. */
function buildDealerMap(dealers: DealerFixture[]): Map<string, DealerFixture> {
	const map = new Map<string, DealerFixture>();
	for (const d of dealers) {
		map.set(d.id, d);
	}
	return map;
}

/** Case-insensitive match: vehicle value must match ANY of the filter values. */
function arrayMatch(value: string | undefined, filters: string[] | undefined): boolean {
	if (!filters || filters.length === 0) return true;
	if (!value) return false;
	return filters.some((f) => value.toUpperCase() === f.toUpperCase());
}

/** Case-insensitive substring match for color filters (multi-value). */
function colorArrayMatch(color: InventoryVehicle['exteriorColor'], filters: string[] | undefined): boolean {
	if (!filters || filters.length === 0) return true;
	if (!color) return false;
	return filters.some((f) => {
		const upper = f.toUpperCase();
		return (
			(color.descColor?.toUpperCase().includes(upper) ?? false) ||
			(color.marketingName?.toUpperCase().includes(upper) ?? false)
		);
	});
}

type AvailableFilterField =
	| 'models'
	| 'makes'
	| 'modelYears'
	| 'trims'
	| 'bodyStyles'
	| 'fuelTypes'
	| 'driveTrains'
	| 'transmissions'
	| 'exteriorColors'
	| 'interiorColors'
	| 'productStates'
	| 'inventoryStatuses';

interface InvalidAvailableFilter {
	field: AvailableFilterField;
	invalidValues: string[];
	validValues: string[];
}

const EXACT_AVAILABLE_FILTER_FIELDS = [
	'models',
	'makes',
	'modelYears',
	'trims',
	'bodyStyles',
	'fuelTypes',
	'driveTrains',
	'transmissions',
	'productStates',
	'inventoryStatuses',
] as const;

function buildFilterValues(
	vehicles: InventoryVehicle[],
	accessor: (v: InventoryVehicle) => string | undefined,
): string[] {
	const values = new Set<string>();
	for (const v of vehicles) {
		const value = accessor(v);
		if (value) values.add(value);
	}
	return Array.from(values).sort((a, b) => a.localeCompare(b));
}

function buildColorFilterValues(
	vehicles: InventoryVehicle[],
	accessor: (v: InventoryVehicle) => InventoryVehicle['exteriorColor'],
): string[] {
	const values = new Set<string>();
	for (const v of vehicles) {
		const color = accessor(v);
		if (color?.marketingName) values.add(color.marketingName);
		if (color?.descColor) values.add(color.descColor);
	}
	return Array.from(values).sort((a, b) => a.localeCompare(b));
}

function normalizeBodyStyle(value: string | undefined): AvailableInventoryFilters['bodyStyles'][number] | undefined {
	const parsed = BodyStyleTypeSchema.safeParse(value?.toUpperCase());
	return parsed.success ? parsed.data : undefined;
}

function buildBodyStyleFilterValues(vehicles: InventoryVehicle[]): AvailableInventoryFilters['bodyStyles'] {
	const values = new Set<AvailableInventoryFilters['bodyStyles'][number]>();
	for (const v of vehicles) {
		const value = normalizeBodyStyle(v.bodyStyle);
		if (value) values.add(value);
	}
	return Array.from(values).sort((a, b) => a.localeCompare(b));
}

function buildPriceRange(vehicles: InventoryVehicle[]): AvailableInventoryFilters['priceRange'] {
	let min = Number.POSITIVE_INFINITY;
	let max = Number.NEGATIVE_INFINITY;
	let currencyCode = 'USD';

	for (const v of vehicles) {
		if (v.price?.value == null) continue;
		min = Math.min(min, v.price.value);
		max = Math.max(max, v.price.value);
		currencyCode = v.price.currencyCode ?? currencyCode;
	}

	if (!Number.isFinite(min) || !Number.isFinite(max)) {
		return { min: 0, max: 0, currencyCode };
	}

	return { min, max, currencyCode };
}

function buildAvailableInventoryFilters(inventory: InventoryVehicle[]): AvailableInventoryFilters {
	return {
		scope: 'brand',
		models: buildFilterValues(inventory, (v) => v.model),
		makes: buildFilterValues(inventory, (v) => v.make),
		modelYears: buildFilterValues(inventory, (v) => v.modelYear),
		trims: buildFilterValues(inventory, (v) => v.trim),
		bodyStyles: buildBodyStyleFilterValues(inventory),
		fuelTypes: buildFilterValues(inventory, (v) => v.fuelType) as AvailableInventoryFilters['fuelTypes'],
		driveTrains: buildFilterValues(inventory, (v) => v.driveTrain),
		transmissions: buildFilterValues(inventory, (v) => v.transmission),
		exteriorColors: buildColorFilterValues(inventory, (v) => v.exteriorColor),
		interiorColors: buildColorFilterValues(inventory, (v) => v.interiorColor),
		productStates: buildFilterValues(inventory, (v) => v.productState) as AvailableInventoryFilters['productStates'],
		inventoryStatuses: buildFilterValues(
			inventory,
			(v) => v.inventoryStatus,
		) as AvailableInventoryFilters['inventoryStatuses'],
		priceRange: buildPriceRange(inventory),
	};
}

function findInvalidExactValues(filters: string[] | undefined, validValues: string[]): string[] {
	if (!filters || filters.length === 0) return [];
	const validSet = new Set(validValues.map((v) => v.toUpperCase()));
	return filters.filter((value) => !validSet.has(value.toUpperCase()));
}

function findInvalidColorValues(filters: string[] | undefined, validValues: string[]): string[] {
	if (!filters || filters.length === 0) return [];
	return filters.filter((filter) => {
		const upper = filter.toUpperCase();
		return !validValues.some((value) => value.toUpperCase().includes(upper));
	});
}

function getInputFilterValues(input: InventorySearchInput, field: AvailableFilterField): string[] | undefined {
	const value = input[field];
	return Array.isArray(value) ? value.map(String) : undefined;
}

function getAvailableFilterValues(availableFilters: AvailableInventoryFilters, field: AvailableFilterField): string[] {
	return (availableFilters[field] ?? []).map(String);
}

function createInvalidFilter(
	field: AvailableFilterField,
	invalidValues: string[],
	validValues: string[],
): InvalidAvailableFilter | undefined {
	if (invalidValues.length === 0) return undefined;
	return {
		field,
		invalidValues,
		validValues,
	};
}

function validateAvailableFilters(
	input: InventorySearchInput,
	availableFilters: AvailableInventoryFilters,
): InvalidAvailableFilter[] {
	const filters: Array<InvalidAvailableFilter | undefined> = [];

	for (const field of EXACT_AVAILABLE_FILTER_FIELDS) {
		const validValues = getAvailableFilterValues(availableFilters, field);
		filters.push(
			createInvalidFilter(field, findInvalidExactValues(getInputFilterValues(input, field), validValues), validValues),
		);
	}

	filters.push(
		createInvalidFilter(
			'exteriorColors',
			findInvalidColorValues(input.exteriorColors, availableFilters.exteriorColors),
			availableFilters.exteriorColors,
		),
	);

	filters.push(
		createInvalidFilter(
			'interiorColors',
			findInvalidColorValues(input.interiorColors, availableFilters.interiorColors),
			availableFilters.interiorColors,
		),
	);

	return filters.filter((filter): filter is InvalidAvailableFilter => filter != null);
}

function formatFilterValues(label: string, values: string[]): string {
	return values.length > 0 ? `${label}: ${values.join(', ')}` : `${label}: none`;
}

function formatAvailableFilters(availableFilters: AvailableInventoryFilters): string {
	return [
		formatFilterValues('models', availableFilters.models),
		formatFilterValues('makes', availableFilters.makes ?? []),
		formatFilterValues('modelYears', availableFilters.modelYears),
		formatFilterValues('trims', availableFilters.trims),
		formatFilterValues('bodyStyles', availableFilters.bodyStyles),
		formatFilterValues('fuelTypes', availableFilters.fuelTypes),
		formatFilterValues('driveTrains', availableFilters.driveTrains),
		formatFilterValues('transmissions', availableFilters.transmissions),
		formatFilterValues('exteriorColors', availableFilters.exteriorColors),
		formatFilterValues('interiorColors', availableFilters.interiorColors),
		formatFilterValues('productStates', availableFilters.productStates),
		formatFilterValues('inventoryStatuses', availableFilters.inventoryStatuses),
		`priceRange: ${availableFilters.priceRange.min}-${availableFilters.priceRange.max} ${availableFilters.priceRange.currencyCode}`,
	].join('\n');
}

function formatInvalidFilterResponse(
	brandName: string,
	invalidFilters: InvalidAvailableFilter[],
	availableFilters: AvailableInventoryFilters,
): string {
	const lines = [
		`Invalid ${brandName} inventory filter values.`,
		'',
		`The following search_inventory filters are not valid for ${brandName} inventory:`,
		...invalidFilters.map((filter) => `- ${filter.field}: ${filter.invalidValues.join(', ')}`),
		'',
		`Correct equivalent filter spellings and retry search_inventory. If an explicitly requested value is absent from the available ${brandName} filter values below, explain that the searched inventory sample does not contain that requirement and ask before changing it. Do not silently substitute another year, model, or condition, or recommend unverified alternatives:`,
		'',
		formatAvailableFilters(availableFilters),
	];

	return lines.join('\n');
}

interface FilteredVehicle {
	vehicle: InventoryVehicle;
	distanceMiles?: number;
}

function filterInventory(
	inventory: InventoryVehicle[],
	input: InventorySearchInput,
	geo: GeoContext | undefined,
	dealerMap: Map<string, DealerFixture>,
): FilteredVehicle[] {
	const results: FilteredVehicle[] = [];

	for (const v of inventory) {
		// Array filters (OR within each facet)
		if (!arrayMatch(v.model, input.models)) continue;
		if (!arrayMatch(v.make, input.makes)) continue;
		if (!arrayMatch(v.modelYear, input.modelYears)) continue;
		if (!arrayMatch(v.trim, input.trims)) continue;
		if (!arrayMatch(v.bodyStyle, input.bodyStyles)) continue;
		if (!arrayMatch(v.fuelType, input.fuelTypes)) continue;
		if (!arrayMatch(v.driveTrain, input.driveTrains)) continue;
		if (!arrayMatch(v.transmission, input.transmissions)) continue;
		if (!arrayMatch(v.productState, input.productStates)) continue;
		if (!arrayMatch(v.inventoryStatus, input.inventoryStatuses)) continue;

		// Color filters (case-insensitive substring, multi-value)
		if (!colorArrayMatch(v.exteriorColor, input.exteriorColors)) continue;
		if (!colorArrayMatch(v.interiorColor, input.interiorColors)) continue;

		// Price range (exclude vehicles with no price when filtering)
		if (input.minPrice != null || input.maxPrice != null) {
			if (v.price?.value == null) continue;
			if (input.minPrice != null && v.price.value < input.minPrice) continue;
			if (input.maxPrice != null && v.price.value > input.maxPrice) continue;
		}

		// Geo distance
		let distanceMiles: number | undefined;
		if (geo && v.dealer?.dealerId) {
			const dealer = dealerMap.get(v.dealer.dealerId);
			if (dealer?.location) {
				distanceMiles = haversineDistance(
					geo.latitude,
					geo.longitude,
					dealer.location.latitude,
					dealer.location.longitude,
				);
				// Only apply distance cutoff when maxDistance is explicitly set.
				// See resolveGeoContext() DECISION comment for why there is no default.
				if (geo.maxDistance != null) {
					const maxMiles = geo.distanceUnit === 'KILOMETERS' ? geo.maxDistance / KM_PER_MILE : geo.maxDistance;
					if (distanceMiles > maxMiles) continue;
				}
			} else {
				logger.debug(
					{ vehicleKey: v.vehicleKey, dealerId: v.dealer?.dealerId },
					'vehicle excluded — dealer not in geo map',
				);
				continue;
			}
		}

		results.push({ vehicle: v, distanceMiles });
	}

	return results;
}

/**
 * Sort results per spec SortField enum.
 * PRICE_ASC/PRICE_DESC bake direction in. DISTANCE and MODEL_YEAR use sortDirection.
 */
function sortResults(
	results: FilteredVehicle[],
	sortBy: SortField | undefined,
	sortDirection: 'ASC' | 'DESC' = 'ASC',
	hasGeo: boolean = false,
): FilteredVehicle[] {
	const effectiveSort: SortField | undefined = sortBy ?? (hasGeo ? 'DISTANCE' : undefined);
	if (!effectiveSort || effectiveSort === 'RELEVANCE') return results;

	let dir: number;
	switch (effectiveSort) {
		case 'PRICE_ASC':
			dir = 1;
			break;
		case 'PRICE_DESC':
			dir = -1;
			break;
		default:
			dir = sortDirection === 'DESC' ? -1 : 1;
	}

	return [...results].sort((a, b) => {
		let aVal: number | string | undefined;
		let bVal: number | string | undefined;

		switch (effectiveSort) {
			case 'PRICE_ASC':
			case 'PRICE_DESC':
				aVal = a.vehicle.price?.value;
				bVal = b.vehicle.price?.value;
				break;
			case 'DISTANCE':
				aVal = a.distanceMiles;
				bVal = b.distanceMiles;
				break;
			case 'MODEL_YEAR':
				aVal = a.vehicle.modelYear;
				bVal = b.vehicle.modelYear;
				break;
			default:
				return 0;
		}

		if (aVal == null && bVal == null) return a.vehicle.vehicleKey.localeCompare(b.vehicle.vehicleKey);
		if (aVal == null) return 1;
		if (bVal == null) return -1;
		if (aVal < bVal) return -1 * dir;
		if (aVal > bVal) return 1 * dir;
		return a.vehicle.vehicleKey.localeCompare(b.vehicle.vehicleKey);
	});
}

/* ============================================
   Response mapping — spec §3.1 types
   ============================================ */

function mapToStandardsDealer(
	dealer: DealerFixture,
	distanceMiles?: number,
	distanceUnit: DistanceUnit = 'MILES',
): Dealer {
	const distanceValue =
		distanceMiles != null
			? distanceUnit === 'KILOMETERS'
				? Math.round(distanceMiles * KM_PER_MILE * 10) / 10
				: Math.round(distanceMiles * 10) / 10
			: undefined;
	const distanceUom = distanceUnit === 'KILOMETERS' ? 'km' : 'mi';

	return {
		dealerId: dealer.id,
		dealerName: dealer.name,
		website: dealer.website,
		address: `${dealer.address.street}, ${dealer.address.city}, ${dealer.address.state} ${dealer.address.zipCode}, ${dealer.address.country}`,
		street: dealer.address.street,
		city: dealer.address.city,
		state: dealer.address.state,
		country: dealer.address.country,
		zip: dealer.address.zipCode,
		contactDetails: dealer.phone,
		addressTitle: dealer.name,
		position: {
			latitude: dealer.location.latitude,
			longitude: dealer.location.longitude,
		},
		...(distanceValue != null && {
			distance: {
				value: distanceValue,
				uom: distanceUom,
				display: `${distanceValue} ${distanceUom}`,
			},
		}),
	};
}

function mapToStandardsPrice(vehicle: InventoryVehicle, config: BrandPackConfig): PriceSummary | undefined {
	const price = vehicle.price;
	if (!price) return undefined;
	return {
		prices: [
			{
				priceTypes: [getInventoryPriceType(config, vehicle.productState)],
				value: price.value,
				displayValue: price.displayValue,
				currencyCode: price.currencyCode,
			},
		],
	};
}

function mapToSearchResult(
	item: FilteredVehicle,
	dealerMap: Map<string, DealerFixture>,
	config: BrandPackConfig,
	distanceUnit: DistanceUnit = 'MILES',
): InventorySearchResult {
	const v = item.vehicle;
	const dealerFixture = v.dealer?.dealerId ? dealerMap.get(v.dealer.dealerId) : undefined;

	return {
		vehicleKey: v.vehicleKey,
		vin: v.vin,
		stockNumber: v.stockNumber,
		modelYear: v.modelYear,
		make: v.make,
		model: v.model,
		trim: v.trim,
		bodyStyle: v.bodyStyle?.toUpperCase(),
		productState: v.productState as InventorySearchResult['productState'],
		inventoryStatus: v.inventoryStatus as InventorySearchResult['inventoryStatus'],
		fuelType: v.fuelType as InventorySearchResult['fuelType'],
		driveTrain: v.driveTrain,
		transmission: v.transmission,
		engineTypeDescription: v.engineTypeDescription,
		exteriorColor: v.exteriorColor,
		interiorColor: v.interiorColor,
		price: mapToStandardsPrice(v, config),
		primaryImageHref: resolvePackAssetUrl(v.primaryImageHref),
		dealer: dealerFixture ? mapToStandardsDealer(dealerFixture, item.distanceMiles, distanceUnit) : undefined,
		odometer: v.odometer,
		availableDate: v.availableDate,
		features: v.features,
	};
}

/* ============================================
   Tool registration
   ============================================ */

export function registerInventorySearchTool(server: McpServer): void {
	const config = getPackConfig();

	registerAppTool(
		server,
		'search_inventory',
		{
			title: `${config.name} Inventory Search`,
			description: `## Search ${config.name} Inventory

${buildInventorySearchPurpose(config)}

For details or photos of a specific returned car, call get_inventory_listing with its vehicleKey. If multiple listings match a follow-up and no car is selected, ask which one; do not substitute general catalog or web results.

Use returned inventory records as the source of truth for vehicles, prices, trims, dealer locations, and follow-up recommendations. Respect any snapshot notice. Never infer availability from general product catalogs, the configured make portfolio, or web images. ${buildInventorySearchScopeGuidance(config)}

Use this for direct vehicle requests and broad shopping intents, including:
- specific models, trims, years, body styles, colors, drivetrain, fuel type, inventory status, or price range
- location-aware shopping using ZIP code, coordinates, or host-provided location
- follow-up refinements like cheaper, closer, larger, electric, certified, new, used, model-only, under a budget, or AWD

If this tool reports invalid filter values, correct equivalent spellings, but ask before replacing an explicit user requirement with an alternative from the error response. Do not provide generic market recommendations as an automatic fallback.

Result semantics:
- totalResults is the total number of matching ${config.name} vehicles in inventory.
- results contains up to 30 listings for the inventory widget. pagination distinguishes the total matching inventory from this page.
- To load the next page, repeat the same filters and sort with offset=pagination.nextOffset. Reset offset to 0 when changing criteria. Pagination does not reserve inventory; availability may change between calls.
- availableFilters contains valid ${config.name} inventory values for refining future searches.
- appliedFilters shows which filters were used.
- The widget renders returned vehicles and handles visual browsing, scrolling, details, and dealer contact.

Do not use this tool for:
- customer-owned vehicles
- service scheduling or appointment booking
- reservations, holds, deposits, negotiation, or purchase commitments
- non-${config.name} recommendations

Location: only pass postalCode or latitude/longitude when the user explicitly requests that location. For "near me" without an explicit location, omit these inputs: the server uses the authenticated customer's registered ZIP first, then the host location estimate. Do not copy estimated host coordinates into explicit inputs or ask a signed-in customer for their location before searching.

After the tool returns, give a brief orientation or recommendation strategy. Do not repeat every vehicle card shown in the widget. Offer useful next steps such as refining by model, price, distance, trim, new/used/certified status, or opening a specific vehicle.

NOTE: This tool is read-only. It cannot reserve, hold, or modify inventory.`,
			inputSchema: InventorySearchInputSchema,
			outputSchema: InventorySearchOutputSchema,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				securitySchemes: [...noauthMeta()._meta.securitySchemes, ...oauth2Meta(['profile'])._meta.securitySchemes],
				ui: { resourceUri: getTemplateUri('inventory-app') },
				'openai/toolInvocation/invoking': `Searching ${config.name} inventory...`,
				'openai/toolInvocation/invoked': `${config.name} inventory results ready.`,
			},
		},
		async (input: InventorySearchInput, extra) => {
			logger.info({ input }, 'search_inventory invoked');

			try {
				const { locale } = extractRequestContext(
					withConversationLocale(extra as Record<string, unknown>, input.conversationLocale),
				);
				const localeConfig = getLocaleConfig(locale);
				const defaultDistanceUnit: DistanceUnit = localeConfig.distanceUnit === 'km' ? 'KILOMETERS' : 'MILES';

				const inventory = await requireProvider('inventory').list();
				const availableFilters = buildAvailableInventoryFilters(inventory);
				const invalidFilters = validateAvailableFilters(input, availableFilters);
				if (invalidFilters.length > 0) {
					logger.info({ invalidFilters }, 'search_inventory rejected invalid filter values');
					return {
						content: [
							{
								type: 'text' as const,
								text: [
									config.inventorySnapshot
										? `This is only the ${config.name} demo snapshot captured ${config.inventorySnapshot.asOf}, not live stock. Missing filter values describe this sample only, not the retailer’s complete inventory.`
										: '',
									formatInvalidFilterResponse(config.name, invalidFilters, availableFilters),
								]
									.filter(Boolean)
									.join('\n\n'),
							},
						],
						isError: true,
					};
				}

				const dealers = await requireProvider('dealers').inventorySellers();
				const dealerMap = buildDealerMap(dealers);

				const geo = await resolveGeoContext(input, extra as Record<string, unknown>, defaultDistanceUnit);
				logger.debug(
					{
						geoResolved: geo != null,
						source: geo?.source ?? 'none',
						latitude: geo?.latitude,
						longitude: geo?.longitude,
						maxDistance: geo?.maxDistance,
					},
					'geo context resolved',
				);

				const filtered = filterInventory(inventory, input, geo, dealerMap);
				const sorted = sortResults(filtered, input.sortBy, input.sortDirection, geo != null);

				const makeCounts = new Map<string, number>();
				for (const { vehicle } of filterInventory(inventory, { ...input, makes: undefined }, geo, dealerMap)) {
					makeCounts.set(vehicle.make, (makeCounts.get(vehicle.make) ?? 0) + 1);
				}
				availableFilters.makeCounts = (availableFilters.makes ?? []).map((make) => ({
					make,
					count: makeCounts.get(make) ?? 0,
				}));
				const totalResults = sorted.length;
				const offset = input.offset ?? 0;
				const limit = input.limit ?? INVENTORY_PAGE_LIMIT;
				const page = sorted.slice(offset, offset + limit);
				const nextOffset = offset + page.length;
				const hasMore = nextOffset < totalResults;
				const pagination = {
					offset,
					limit,
					returned: page.length,
					hasMore,
					...(hasMore && { nextOffset }),
				};
				const distanceUnit = geo?.distanceUnit ?? 'MILES';
				const now = new Date();
				const results = page.map((item) => {
					const { highlights } = resolveInventoryHighlights(item.vehicle, config.inventoryHighlights, now);
					return {
						...mapToSearchResult(item, dealerMap, config, distanceUnit),
						...(highlights !== undefined && { highlights }),
					};
				});
				const { presentation } = resolveInventoryHighlights({}, config.inventoryHighlights, now);
				if (presentation)
					presentation.highlightsAreSimulated = results.some((result) =>
						result.highlights?.some((highlight) => highlight.source.kind === 'DEMO'),
					);

				logger.info(
					{
						totalInventory: inventory.length,
						matchedCount: totalResults,
						returnedCount: results.length,
						offset,
						pageLimit: limit,
					},
					'search_inventory completed',
				);

				const appliedFilters: AppliedFilters = {};
				for (const key of [
					'models',
					'makes',
					'modelYears',
					'trims',
					'bodyStyles',
					'fuelTypes',
					'driveTrains',
					'transmissions',
					'exteriorColors',
					'interiorColors',
					'productStates',
					'inventoryStatuses',
					'minPrice',
					'maxPrice',
					'postalCode',
					'maxDistance',
				] as const) {
					const val = input[key];
					if (val != null && (!Array.isArray(val) || val.length > 0)) {
						(appliedFilters as Record<string, unknown>)[key] = val;
					}
				}

				if (geo?.source === 'customerProfile') {
					appliedFilters.postalCode = geo.postalCode;
				}

				const hasResults = totalResults > 0;

				const summary = hasResults
					? `Found ${totalResults} matching ${config.name} vehicles. Returned ${results.length} listings from offset ${offset} in the widget.${hasMore ? ` More listings are available at offset ${nextOffset}.` : ''}`
					: `No matching vehicles were found in the searched ${config.name} inventory. Follow SYSTEM_CONSTRAINT for next steps; do not invent alternatives or silently change the requested criteria.`;

				const SYSTEM_CONSTRAINT = buildInventoryConstraint(config, hasResults);
				if (presentation) SYSTEM_CONSTRAINT.highlightGuidance = inventoryHighlightGuidance(config.name);
				if (geo?.source === 'customerProfile') {
					SYSTEM_CONSTRAINT.locationSource = 'customerProfile';
					SYSTEM_CONSTRAINT.reuseAccountLocation = true;
					SYSTEM_CONSTRAINT.doNotAskForLocationAgain = true;
				}

				// Response envelope per spec §2.2 InventorySearchOutput
				if (config.policy.applyCatalogConstraintToInventory)
					Object.assign(SYSTEM_CONSTRAINT, buildProductCatalogConstraint(config));
				const structuredContent: InventorySearchOutput = {
					conversationLocale: locale,
					totalResults,
					pagination,
					results,
					...(presentation && { presentation }),
					...(Object.keys(appliedFilters).length > 0 && { appliedFilters }),
					availableFilters,
					SYSTEM_CONSTRAINT,
				};

				return {
					content: [
						{
							type: 'text' as const,
							text:
								geo?.source === 'customerProfile'
									? `${summary} Distances are based on the ZIP code in your account profile, not your estimated current location.`
									: summary,
						},
					],
					structuredContent,
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ error: errorMsg }, 'search_inventory failed');
				return createMCPErrorResponse(ERROR_CODES.SEARCH_FAILED, `Error searching inventory: ${errorMsg}`, { input });
			}
		},
	);
}
