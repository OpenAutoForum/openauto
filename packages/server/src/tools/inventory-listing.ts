/**
 * get_inventory_listing Tool
 *
 * Returns full detail for a single vehicle listing by vehicleKey.
 * Data source: the active pack's inventory provider, looked up by key.
 *
 * Input/output schemas imported from @openautoforum/standards operations.
 * Conforms to the current inventory listing operation contract.
 */

import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/server';
import type { Dealer as DealerRecord } from '@openautoforum/brand-pack';
import type {
	Dealer,
	VehicleIdentifier,
	VehicleOption,
	VehiclePriceSummary,
	VehicleSpecification,
} from '@openautoforum/standards';
import type { InventoryGetListingInput, InventoryGetListingOutput } from '@openautoforum/standards/vehicle/operations';
import {
	InventoryGetListingInputSchema,
	InventoryGetListingOutputSchema,
} from '@openautoforum/standards/vehicle/operations';
import { createMCPErrorResponse, ERROR_CODES } from '../lib/errors.js';
import { inventoryHighlightGuidance, resolveInventoryHighlights } from '../lib/inventory-highlights.js';
import { createLogger } from '../lib/logger.js';
import { resolvePackAssetUrl } from '../lib/pack-asset-url.js';
import {
	buildInventoryListingConstraint,
	buildProductCatalogConstraint,
	getInventoryPriceType,
} from '../lib/posture.js';
import { resolveRequestLocale, withConversationLocale } from '../lib/request-context.js';
import { noauthMeta } from '../lib/security-schemes.js';
import { getPackConfig, requireProvider } from '../pack/active-pack.js';

const logger = createLogger('inventory-listing');

/* ============================================
   Response mapping — provider data → spec types
   ============================================ */

type DealerFixture = DealerRecord;

function buildDealerMap(dealers: DealerFixture[]): Map<string, DealerFixture> {
	const map = new Map<string, DealerFixture>();
	for (const d of dealers) {
		map.set(d.id, d);
	}
	return map;
}

function mapToStandardsDealer(dealer: DealerFixture): Dealer {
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
	};
}

/* ============================================
   Tool registration
   ============================================ */

export function registerInventoryListingTool(server: McpServer): void {
	const config = getPackConfig();

	registerAppTool(
		server,
		'get_inventory_listing',
		{
			title: `${config.name} Vehicle Details`,
			description: `Use this when the user asks for details, photos, equipment, mileage, price, or the listing link for a specific ${config.name} inventory vehicle, including follow-ups like "tell me more about this SUV". Also used by the inventory widget.

Use the vehicleKey from the selected vehicle in widget context or an unambiguous previous inventory result. Never invent a key. If several vehicles match and none is selected, ask which listing the user means. General model/trim specifications belong to search_products and get_product_trims; they do not confirm this vehicle's equipment. Use only this listing's returned facts and photos for this car; report missing information rather than substituting outside sources. If the key is not found, explain and offer another inventory search.

Returns the complete listing for a single vehicle by vehicleKey. Output contains:
- vehicleIdentifier: VIN, stock number, make, model, year, trim
- vehicleSpecification: body style, drivetrain, transmission, engine, fuel type, colors
- vehiclePriceSummaries: price breakdowns (MSRP, retail, etc.)
- vehicleOptions: installed options and packages
- vehicleMedias: actual photos of this exact inventory vehicle. Use these URLs directly; do not search for illustrative or generic model images, including image carousels. If a photo cannot be displayed, link to listingHref instead.
- dealer: dealer info with address and phone
- odometer, condition, availableDate
- SYSTEM_CONSTRAINT: response guidance — follow its directives

NOTE: This tool is read-only. It cannot reserve, hold, or modify inventory.`,
			inputSchema: InventoryGetListingInputSchema,
			outputSchema: InventoryGetListingOutputSchema,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...noauthMeta()._meta,
				ui: { visibility: ['model', 'app'] as const },
				'openai/toolInvocation/invoking': `Loading ${config.name} vehicle details...`,
				'openai/toolInvocation/invoked': `${config.name} vehicle details ready.`,
			},
		},
		async (input: InventoryGetListingInput, extra) => {
			const locale = resolveRequestLocale(withConversationLocale(extra, input.conversationLocale));
			logger.info({ input }, 'get_inventory_listing invoked');

			try {
				const vehicle = await requireProvider('inventory').findByKey(input.vehicleKey);

				if (!vehicle) {
					logger.warn({ vehicleKey: input.vehicleKey }, 'vehicle not found');
					return createMCPErrorResponse(
						ERROR_CODES.NOT_FOUND,
						`Vehicle with key "${input.vehicleKey}" was not found.`,
						{ vehicleKey: input.vehicleKey },
					);
				}

				const dealers = await requireProvider('dealers').inventorySellers();
				const dealerMap = buildDealerMap(dealers);

				const vehicleIdentifier: VehicleIdentifier = {
					vin: vehicle.vin,
					stockNumber: vehicle.stockNumber,
					make: vehicle.make,
					model: vehicle.model,
					modelYear: vehicle.modelYear,
					trim: vehicle.trim,
				};

				const vehicleSpecification: VehicleSpecification = {
					bodyStyle: vehicle.bodyStyle,
					driveTrain: vehicle.driveTrain,
					transmission: vehicle.transmission,
					engineTypeDescription: vehicle.engineTypeDescription,
					fuelType: vehicle.fuelType as VehicleSpecification['fuelType'],
					exteriorColor: vehicle.exteriorColor,
					interiorColor: vehicle.interiorColor,
				};

				const vehiclePriceSummaries: VehiclePriceSummary[] = vehicle.price
					? [
							{
								vehiclePriceName:
									getInventoryPriceType(config, vehicle.productState) === 'LIST'
										? 'Listing price'
										: vehicle.productState === 'NEW'
											? 'MSRP'
											: 'Retail',
								price: {
									priceTypes: [getInventoryPriceType(config, vehicle.productState)],
									value: vehicle.price.value,
									displayValue: vehicle.price.displayValue,
									currencyCode: vehicle.price.currencyCode,
								},
							},
						]
					: [];

				const vehicleOptions: VehicleOption[] = (vehicle.features ?? []).map((feature) => ({
					optionName: feature,
				}));

				const imageHrefs = (
					vehicle.imageHrefs?.length ? vehicle.imageHrefs : vehicle.primaryImageHref ? [vehicle.primaryImageHref] : []
				).map((href) => resolvePackAssetUrl(href));

				const vehicleMedias = imageHrefs.map((href, i) => ({
					vehicleMediaKey: `${vehicle.vehicleKey}-img-${i}`,
					mediaHref: href,
					mediaName: `View ${i + 1}`,
				}));

				const dealerFixture = vehicle.dealer?.dealerId ? dealerMap.get(vehicle.dealer.dealerId) : undefined;

				const priceDisplay = vehicle.price?.displayValue ?? 'Price not available';
				const summary = `${vehicle.modelYear} ${vehicle.make} ${vehicle.model} ${vehicle.trim} — ${priceDisplay}. ${vehicle.inventoryStatus}.`;

				const SYSTEM_CONSTRAINT = buildInventoryListingConstraint(config);
				const merchandising = resolveInventoryHighlights(vehicle, config.inventoryHighlights);
				if (merchandising.presentation) SYSTEM_CONSTRAINT.highlightGuidance = inventoryHighlightGuidance(config.name);

				if (config.policy.applyCatalogConstraintToInventory)
					Object.assign(SYSTEM_CONSTRAINT, buildProductCatalogConstraint(config));
				const structuredContent: InventoryGetListingOutput = {
					conversationLocale: locale,
					vehicleKey: vehicle.vehicleKey,
					...merchandising,
					listingHref: vehicle.listingHref,
					vehicleIdentifier,
					productState: vehicle.productState as InventoryGetListingOutput['productState'],
					inventoryStatus: vehicle.inventoryStatus as InventoryGetListingOutput['inventoryStatus'],
					odometer: vehicle.odometer,
					vehicleSpecification,
					vehicleOptions: vehicleOptions.length > 0 ? vehicleOptions : undefined,
					vehiclePriceSummaries: vehiclePriceSummaries.length > 0 ? vehiclePriceSummaries : undefined,
					vehicleMedias: vehicleMedias.length > 0 ? vehicleMedias : undefined,
					dealer: dealerFixture ? mapToStandardsDealer(dealerFixture) : undefined,
					availableDate: vehicle.availableDate,
					SYSTEM_CONSTRAINT,
				};

				logger.info({ vehicleKey: vehicle.vehicleKey }, 'get_inventory_listing completed');

				return {
					content: [
						{
							type: 'text' as const,
							text: [
								summary,
								vehicle.listingHref ? `Listing: ${vehicle.listingHref}` : '',
								imageHrefs.length
									? `Actual listing photos (use these exact URLs, never generic model images or web image search):\n${imageHrefs.map((href, index) => `Photo ${index + 1}: ${href}`).join('\n')}`
									: 'No listing photos available. Do not substitute outside photos.',
							]
								.filter(Boolean)
								.join('\n'),
						},
					],
					structuredContent,
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ error: errorMsg }, 'get_inventory_listing failed');
				return createMCPErrorResponse(ERROR_CODES.LOOKUP_FAILED, `Error fetching vehicle listing: ${errorMsg}`, {
					vehicleKey: input.vehicleKey,
				});
			}
		},
	);
}
