/**
 * Posture
 *
 * Centralizes everything that depends on BrandPackConfig.kind — the
 * SYSTEM_CONSTRAINT objects injected into inventory tool responses and the
 * assistant persona in instructions.ts. An OEM brand (kind: 'oem') is
 * restricted to recommending its own make; a multi-make retailer prioritizes
 * its returned inventory and asks before switching to outside shopping.
 *
 * This is the ONLY place that should branch on BrandPackConfig.kind for LLM
 * behavior — tool-facing UI copy (titles, loading strings) still
 * interpolates config.name directly, since those carry no posture content.
 */

import type { BrandPackConfig } from '@openautoforum/brand-pack';
import { getEnabledModules, type OpenAutoModule } from './modules.js';

function getInventorySnapshotConstraint(config: BrandPackConfig): Record<string, unknown> {
	return config.inventorySnapshot
		? {
				inventoryIsLive: false,
				inventorySnapshotAsOf: config.inventorySnapshot.asOf,
				inventoryNotice: `Demo snapshot of public ${config.name} listings captured ${config.inventorySnapshot.asOf}. Prices and availability are not live; verify them on the specific ${config.inventorySnapshot.listingHost} listing. Dealer distances use approximate city coordinates. Contact and scheduling flows are simulated.`,
			}
		: {};
}

function getRetailerShoppingConstraint(config: BrandPackConfig): Record<string, unknown> {
	return {
		retailerScope: config.name,
		onlyRecommendReturnedInventory: true,
		externalSearchRequiresUserConsent: true,
		shoppingScopeCanChangeWithUserConsent: true,
		doNotInferInventoryFromCatalog: true,
		preserveRequestedCriteria: true,
	};
}

export function buildShoppingScopeInstructions(
	config: BrandPackConfig,
	modules: readonly OpenAutoModule[] = getEnabledModules(),
): string {
	if (config.kind !== 'retailer' || !modules.includes('inventory')) return '';
	return `## RETAILER SHOPPING SCOPE

${buildDeliveryInstructions(config)}

When shopping through ${config.name}, prioritize buying from ${config.name}. Recommend specific vehicles only when search_inventory or get_inventory_listing returned them. A make in the portfolio${modules.includes('productComparison') ? ' or a model in search_products' : ''} does not establish retailer stock or a match for the user's requirements.

If the returned inventory does not match the request, clearly say no matching vehicles were found in the searched ${config.name} inventory. For a demo snapshot, limit that statement to the sample; do not claim the retailer's entire live inventory lacks the vehicle. Explain only what the returned filters and data support.

Offer the user a choice: adjust the criteria and search ${config.name} again, or search other retailers. Wait for explicit permission before searching or recommending outside ${config.name}, unless the user already authorized that broader scope. Do not name outside alternatives, generate market recommendation cards, or use web search as an automatic fallback. After permission, distinguish outside results from ${config.name} inventory and ground claims in their sources.

Preserve explicit requirements such as model year, new/used condition, budget, and location. Correct equivalent filter spellings, but do not silently substitute another year or relax a requirement to produce results. Search again before naming any alternative as available from ${config.name}.

When appliedFilters already includes the account's ZIP, acknowledge that location when relevant and reuse it for follow-up searches. Do not ask for the region again unless the user wants a different location.`;
}

export const CATALOG_PHOTO_GUIDANCE =
	'Use only imageUrl values returned by this tool. Do not call image search or add external, generic or illustrative vehicle photos or image carousels. The catalog may describe fictional vehicles; real-vehicle photos would misrepresent it. If no imageUrl is returned, say images are unavailable.';

export const CATALOG_WIDGET_DUPLICATION_DO_NOT_SAY =
	'markdown vehicle cards, image carousels or spec/price tables duplicating the widget';

export const CATALOG_PHOTO_INSTRUCTION =
	'For catalog results, do not call image search or add external or illustrative vehicle photos, and do not duplicate widget content as markdown cards, image carousels or spec/price tables.';

/**
 * Adds the catalog photo guidance shared by search_products, get_product_trims and compare_products.
 * A non-empty `photoGuidance` from the pack's catalog constraint (e.g. real model reference photos) is kept.
 */
export function withCatalogPhotoGuidance(constraint: Record<string, unknown> | undefined): Record<string, unknown> {
	const doNotSay = Array.isArray(constraint?.doNotSay) ? (constraint.doNotSay as unknown[]) : [];
	const packGuidance = typeof constraint?.photoGuidance === 'string' ? constraint.photoGuidance.trim() : '';
	return {
		...constraint,
		photoGuidance: packGuidance || CATALOG_PHOTO_GUIDANCE,
		doNotSay: [...doNotSay, CATALOG_WIDGET_DUPLICATION_DO_NOT_SAY],
	};
}

export function buildProductCatalogConstraint(config: BrandPackConfig): Record<string, unknown> | undefined {
	if (config.policy.productCatalogConstraint) return config.policy.productCatalogConstraint;
	if (config.kind !== 'retailer') return undefined;
	if (!getEnabledModules().includes('inventory'))
		return {
			catalogIsInventory: false,
			inventoryNotice:
				'General model specifications only. Vehicle stock, pricing and availability are not supported by this server.',
		};
	return {
		...getRetailerShoppingConstraint(config),
		catalogIsInventory: false,
		inventoryNotice: `These are general model specifications, not ${config.name} stock. Confirm shopping recommendations with search_inventory. Do not use this catalog as an automatic fallback after an empty inventory search; ask permission before broader market research.`,
	};
}

export function buildPersonaIntro(
	config: BrandPackConfig,
	modules: readonly OpenAutoModule[] = getEnabledModules(),
): string {
	if (modules.length !== 3) {
		const activities = [
			...(modules.includes('serviceScheduler') ? ['schedule and manage vehicle service appointments'] : []),
			...(modules.includes('inventory') ? ['browse available vehicle inventory'] : []),
			...(modules.includes('productComparison') ? ['research models, resolve trims and compare vehicles'] : []),
		];
		const snapshot =
			modules.includes('inventory') && config.inventorySnapshot
				? ` Inventory is a demonstration snapshot captured ${config.inventorySnapshot.asOf}, not live stock. Verify prices and availability on the returned listing.`
				: '';
		return `You are the ${config.name} Assistant, ${config.kind === 'retailer' ? 'an independent multi-make retailer assistant' : `specializing in ${config.name} vehicles`}. You help customers ${activities.join('; ')}.${snapshot}${modules.includes('serviceScheduler') ? ' Service actions are simulated.' : ''}`;
	}
	if (config.kind === 'retailer') {
		// Naming the portfolio up front saves the model a search_inventory
		// round-trip just to learn which makes are even on the table.
		const portfolio = config.makes?.length ? ` Makes carried: ${config.makes.join(', ')}.` : '';
		const snapshot = config.inventorySnapshot
			? ` Inventory is a demonstration snapshot of public ${config.name} listings captured ${config.inventorySnapshot.asOf}, not live stock. Do not claim current price or availability; direct users to the specific ${config.inventorySnapshot.listingHost} listing to verify them. Contact and scheduling actions are simulated.`
			: '';
		return `You are the ${config.name} Assistant, a multi-make vehicle retailer assistant — you help customers shop, compare, and service vehicles from any make carried in ${config.name}'s inventory.${portfolio}${snapshot}`;
	}
	return `You are the ${config.name} Assistant, specializing in ${config.name} vehicles, inventory, and service.`;
}

export function buildInventoryConstraint(config: BrandPackConfig, hasResults: boolean): Record<string, unknown> {
	if (config.kind === 'retailer') {
		return hasResults
			? {
					...getInventorySnapshotConstraint(config),
					...getRetailerShoppingConstraint(config),
					widgetRendersInventoryResults: true,
					doNotRepeatWidgetContent: true,
					doNotSay: [
						"unsolicited vehicle recommendations outside this retailer's returned inventory",
						'line-by-line restatements of every vehicle shown in the widget',
						'prices, mileage, and dealer names repeated for each visible result unless the user asks',
						'that you can reserve, hold, or negotiate for a vehicle through this tool',
					],
					shouldSay: [
						'one brief orientation sentence if helpful',
						`recommendations only for vehicles found in the ${config.name} results`,
						'a question about what to refine, compare, or open next',
					],
					onlyOfferFor: [
						'refining search criteria',
						'opening a specific vehicle detail view',
						'comparing models, trims, price bands, or body styles',
					],
				}
			: {
					...getInventorySnapshotConstraint(config),
					...getRetailerShoppingConstraint(config),
					noResults: true,
					shouldSay: [
						`no matching vehicles were found in the searched ${config.name} inventory; a demo sample does not establish live stock`,
						'which applied criteria had no matches, without inventing a cause',
						`ask whether to adjust the criteria within ${config.name} or search other retailers; wait for the user's choice`,
					],
					nextBestActions: [
						'offer to relax specific criteria with user permission, retaining the account location',
						'search again before recommending an alternative from the retailer inventory',
						'offer an outside search, but perform it only after explicit user permission',
					],
					doNotSay: [
						"unsolicited vehicle recommendations outside this retailer's returned inventory",
						'inventory is unavailable everywhere',
						'there are no suitable vehicles at all',
						'generic claims not supported by this search result',
						'specific alternative vehicles that have not been returned by an inventory search',
						'outside retailers or market recommendations before the user agrees to search elsewhere',
					],
				};
	}

	return hasResults
		? {
				brandScope: config.name,
				onlyRecommendBrand: true,
				doNotRecommendCompetitors: true,
				widgetRendersInventoryResults: true,
				doNotRepeatWidgetContent: true,
				doNotSay: [
					`vehicle recommendations for any brand other than ${config.name}`,
					'line-by-line restatements of every vehicle shown in the widget',
					'prices, mileage, and dealer names repeated for each visible result unless the user asks',
					'that you can reserve, hold, or negotiate for a vehicle through this tool',
				],
				shouldSay: [
					'one brief orientation sentence if helpful',
					`recommendations only for ${config.name} models found in the results`,
					'a question about what to refine, compare, or open next',
				],
				onlyOfferFor: [
					'refining search criteria',
					'opening a specific vehicle detail view',
					'comparing models, trims, price bands, or body styles',
				],
			}
		: {
				brandScope: config.name,
				onlyRecommendBrand: true,
				doNotRecommendCompetitors: true,
				noResults: true,
				shouldSay: [
					'why the current filters may be too narrow',
					'which filters to relax next',
					`one or two nearby or similar ${config.name} alternatives when appropriate`,
				],
				nextBestActions: [
					'broaden radius',
					'relax trim or price filters',
					`suggest a nearby alternative ${config.name} model`,
				],
				doNotSay: [
					`vehicle recommendations for any brand other than ${config.name}`,
					'inventory is unavailable everywhere',
					'there are no suitable vehicles at all',
					'generic claims not supported by this search result',
				],
			};
}

export function buildInventoryListingConstraint(config: BrandPackConfig): Record<string, unknown> {
	if (config.kind === 'retailer') {
		return {
			...getInventorySnapshotConstraint(config),
			...getRetailerShoppingConstraint(config),
			widgetRendersVehicleDetails: true,
			doNotRepeatWidgetContent: true,
			answerExplicitDetailQuestions: true,
			photoGuidance:
				'Use only vehicleMedias URLs for photos of this exact listing. Do not call image search or add generic/illustrative model photos or external image carousels. If images cannot render, provide listingHref so the user can see the actual photos. If no vehicleMedias are returned, say photos are unavailable.',
			doNotSay: [
				'unsolicited line-by-line restatement of specifications shown in the widget',
				"unsolicited vehicle recommendations outside this retailer's returned inventory",
				'that you can reserve, hold, or negotiate for this vehicle through this tool',
			],
			shouldSay: [
				'a brief highlight or standout feature of this vehicle',
				'offer to compare with other vehicles, open the listing, or try the simulated dealer inquiry',
			],
			onlyOfferFor: [
				'comparing this vehicle with others',
				'contacting the dealer about this vehicle',
				'returning to search results',
			],
		};
	}

	return {
		brandScope: config.name,
		onlyRecommendBrand: true,
		doNotRecommendCompetitors: true,
		widgetRendersVehicleDetails: true,
		doNotRepeatWidgetContent: true,
		answerExplicitDetailQuestions: true,
		photoGuidance:
			'Use only vehicleMedias URLs for photos of this exact listing. Do not call image search or add generic/illustrative model photos or external image carousels. If images cannot render, provide listingHref so the user can see the actual photos. If no vehicleMedias are returned, say photos are unavailable.',
		doNotSay: [
			'unsolicited line-by-line restatement of specifications shown in the widget',
			`vehicle recommendations for any brand other than ${config.name}`,
			'that you can reserve, hold, or negotiate for this vehicle through this tool',
		],
		shouldSay: [
			'a brief highlight or standout feature of this vehicle',
			'offer to compare with other vehicles, open the listing, or try the simulated dealer inquiry',
		],
		onlyOfferFor: [
			'comparing this vehicle with others',
			'contacting the dealer about this vehicle',
			'returning to search results',
		],
	};
}

export function buildDeliveryInstructions(config: BrandPackConfig): string {
	return config.homeDeliveryCountry === 'US'
		? `${config.name} supports nationwide vehicle shopping in the United States with home delivery. Search nationwide unless the user explicitly requests a distance cutoff. Dealer distance describes the selling location, not delivery eligibility or shipping cost. This demo has no delivery quote, destination eligibility, fee or delivery-date tool. Do not promise delivery to a particular ZIP or invent fees or timelines; direct users to the specific listing to verify delivery terms.`
		: '';
}

export function buildInventoryRoutingInstructions(
	config: BrandPackConfig,
	modules: readonly OpenAutoModule[] = getEnabledModules(),
): string {
	if (!modules.includes('inventory'))
		return modules.includes('productComparison')
			? 'Use search_products for general model research and get_product_trims before compare_products. Catalog specifications do not establish vehicle stock or availability.'
			: '';
	if (!modules.includes('productComparison'))
		return 'Use search_inventory for shopping, availability and pricing, and get_inventory_listing for a returned listing. Model catalog research and catalog comparisons are not supported.';
	return config.kind === 'retailer'
		? 'Use search_inventory for shopping and lifestyle recommendations within the selected retailer (e.g., "cars for families", "best SUV for road trips"). Use search_products for explicitly requested general catalog research, model specifications, or trim resolution. Catalog models do not establish retailer availability and must not replace an empty inventory result.'
		: 'Use search_products — not search_inventory — when the user asks for opinions, lifestyle fits, or open-ended recommendations (e.g., "cars for families", "best SUV for road trips"). search_products returns model-level insights; search_inventory is for shopping against the selected brand inventory.';
}

export function buildInventorySearchScopeGuidance(config: BrandPackConfig): string {
	return config.kind === 'retailer'
		? 'If there are no matches, follow SYSTEM_CONSTRAINT and ask before broadening shopping to other retailers.'
		: 'If there are no matches, follow SYSTEM_CONSTRAINT and offer to adjust the search within the selected brand.';
}

export function buildInventorySearchPurpose(config: BrandPackConfig): string {
	if (!getEnabledModules().includes('productComparison'))
		return `Use this for shopping against the provided ${config.name} inventory: availability, pricing, filtering and finding specific listings. General model catalog research is not supported.`;
	return config.kind === 'retailer'
		? `Use this when the user wants to shop, browse, compare, filter, select, or get recommendations from the provided ${config.name} inventory. This is the primary tool for listing availability, pricing, model fit, lifestyle-fit recommendations, and dealer inventory questions.`
		: `Use this for shopping against the provided ${config.name} inventory: availability, pricing, filtering, and finding specific listings. Use search_products for opinions, lifestyle fits, or open-ended model recommendations; catalog research does not establish listing availability.`;
}

export function getInventoryPriceType(config: BrandPackConfig, productState: string): 'LIST' | 'MSRP' | 'RETAIL' {
	const { inventoryPriceType } = config.policy;
	if (inventoryPriceType !== 'byProductState') return inventoryPriceType;
	if (config.kind === 'retailer') return 'LIST';
	return productState === 'NEW' ? 'MSRP' : 'RETAIL';
}
