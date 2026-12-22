import type { BrandPackConfig } from '@openautoforum/brand-pack';
import { beforeEach, describe, expect, it } from 'vitest';
import { activatePack, getPackConfig, resetActivePack } from '../pack/active-pack.js';
import { testPack } from '../test-support/test-pack.js';
import {
	buildDeliveryInstructions,
	buildInventoryConstraint,
	buildInventoryListingConstraint,
	buildInventorySearchScopeGuidance,
	buildInventoryRoutingInstructions,
	buildPersonaIntro,
	buildProductCatalogConstraint,
	buildShoppingScopeInstructions,
	CATALOG_PHOTO_GUIDANCE,
	CATALOG_WIDGET_DUPLICATION_DO_NOT_SAY,
	getInventoryPriceType,
	withCatalogPhotoGuidance,
} from './posture.js';

let oem: BrandPackConfig;
let retailer: BrandPackConfig;

beforeEach(() => {
	resetActivePack();
	activatePack(testPack, { baseUrl: 'http://localhost:3200' });
	oem = getPackConfig();
	retailer = {
		...oem,
		id: 'sample-retail',
		name: 'Sample Retail',
		kind: 'retailer',
		makes: ['Alpha', 'Beta'],
		inventorySnapshot: { asOf: '2026-01-01', listingHost: 'listings.example.com' },
		homeDeliveryCountry: 'US',
		policy: { applyCatalogConstraintToInventory: false, inventoryPriceType: 'byProductState' },
	};
});

describe('buildProductCatalogConstraint', () => {
	it('returns policy.productCatalogConstraint verbatim', () => {
		expect(buildProductCatalogConstraint(oem)).toBe(oem.policy.productCatalogConstraint);
	});

	it('returns undefined for an OEM pack without a policy constraint', () => {
		expect(
			buildProductCatalogConstraint({ ...oem, policy: { ...oem.policy, productCatalogConstraint: undefined } }),
		).toBe(undefined);
	});

	it('falls back to the retailer logic', () => {
		const constraint = buildProductCatalogConstraint(retailer);
		expect(constraint).toMatchObject({ retailerScope: 'Sample Retail', catalogIsInventory: false });
	});

	it('retailer without the inventory module gets the catalog-only notice', () => {
		resetActivePack();
		activatePack(testPack, { baseUrl: 'http://localhost:3200', modules: ['productComparison'] });
		expect(buildProductCatalogConstraint(retailer)).toEqual({
			catalogIsInventory: false,
			inventoryNotice:
				'General model specifications only. Vehicle stock, pricing and availability are not supported by this server.',
		});
	});
});

describe('getInventoryPriceType', () => {
	it('byProductState: MSRP for NEW, RETAIL otherwise', () => {
		expect(getInventoryPriceType(oem, 'NEW')).toBe('MSRP');
		expect(getInventoryPriceType(oem, 'USED')).toBe('RETAIL');
	});
	it('byProductState: retailers always LIST', () => {
		expect(getInventoryPriceType(retailer, 'NEW')).toBe('LIST');
		expect(getInventoryPriceType(retailer, 'USED')).toBe('LIST');
	});
	it.each(['LIST', 'MSRP', 'RETAIL'] as const)('returns explicit %s verbatim', (inventoryPriceType) => {
		const config = { ...oem, policy: { ...oem.policy, inventoryPriceType } };
		expect(getInventoryPriceType(config, 'NEW')).toBe(inventoryPriceType);
		expect(getInventoryPriceType(config, 'USED')).toBe(inventoryPriceType);
	});
});

describe('buildInventoryConstraint', () => {
	it('OEM with results restricts to its own make', () => {
		const constraint = buildInventoryConstraint(oem, true);
		expect(constraint.brandScope).toBe('Example Motors');
		expect(constraint.onlyRecommendBrand).toBe(true);
		expect(constraint.doNotSay).toContain('vehicle recommendations for any brand other than Example Motors');
	});
	it('OEM without results keeps the no-results copy', () => {
		const constraint = buildInventoryConstraint(oem, false);
		expect(constraint.noResults).toBe(true);
		expect(constraint.onlyRecommendBrand).toBe(true);
	});
	it('retailer does not restrict to a single make', () => {
		for (const hasResults of [true, false]) {
			const constraint = buildInventoryConstraint(retailer, hasResults);
			expect(constraint.onlyRecommendBrand).toBeUndefined();
			expect(constraint.retailerScope).toBe('Sample Retail');
			expect(constraint.inventoryIsLive).toBe(false);
			expect(constraint.inventorySnapshotAsOf).toBe('2026-01-01');
		}
	});
	it('OEM without a snapshot carries no snapshot fields', () => {
		expect(buildInventoryConstraint(oem, true).inventoryIsLive).toBeUndefined();
	});
});

describe('buildInventoryListingConstraint', () => {
	it.each(['oem', 'retailer'] as const)('keeps widget guidance for %s', (kind) => {
		expect(buildInventoryListingConstraint(kind === 'oem' ? oem : retailer)).toMatchObject({
			widgetRendersVehicleDetails: true,
			doNotRepeatWidgetContent: true,
			answerExplicitDetailQuestions: true,
		});
	});
	it('OEM is scoped to its brand, retailer to the retailer', () => {
		expect(buildInventoryListingConstraint(oem).brandScope).toBe('Example Motors');
		expect(buildInventoryListingConstraint(retailer).retailerScope).toBe('Sample Retail');
	});
});

describe('buildPersonaIntro', () => {
	const all = ['serviceScheduler', 'inventory', 'productComparison'] as const;
	it('OEM persona', () => {
		expect(buildPersonaIntro(oem, all)).toBe(
			'You are the Example Motors Assistant, specializing in Example Motors vehicles, inventory, and service.',
		);
	});
	it('retailer persona names the portfolio and snapshot', () => {
		const persona = buildPersonaIntro(retailer, all);
		expect(persona).toContain('a multi-make vehicle retailer assistant');
		expect(persona).toContain('Makes carried: Alpha, Beta.');
		expect(persona).toContain('captured 2026-01-01, not live stock');
	});
	it('omits the makes sentence without a declared portfolio', () => {
		const { makes: _makes, ...rest } = retailer;
		expect(buildPersonaIntro(rest, all)).not.toContain('Makes carried');
	});
	it('scheduler-only packs make no inventory claims', () => {
		for (const config of [oem, retailer]) {
			expect(buildPersonaIntro(config, ['serviceScheduler'])).not.toMatch(/inventory|compare|Makes carried/);
			expect(buildShoppingScopeInstructions(config, ['serviceScheduler'])).toBe('');
		}
	});
	it('catalog-only packs make no inventory or service claims', () => {
		expect(buildPersonaIntro(retailer, ['productComparison'])).not.toMatch(
			/inventory|schedule and manage|not live stock/,
		);
	});
});

describe('shopping scope and routing', () => {
	it('retailer shopping scope applies only with inventory', () => {
		expect(buildShoppingScopeInstructions(retailer, ['inventory'])).toContain('RETAILER SHOPPING SCOPE');
		expect(buildShoppingScopeInstructions(oem, ['inventory'])).toBe('');
	});
	it('OEM routes opinions to the catalog, retailer to inventory', () => {
		const all = ['inventory', 'productComparison'] as const;
		expect(buildInventoryRoutingInstructions(oem, all)).toContain('Use search_products — not search_inventory');
		expect(buildInventoryRoutingInstructions(retailer, all)).toContain('Use search_inventory');
	});
	it('delivery guidance only for packs declaring home delivery', () => {
		expect(buildDeliveryInstructions(retailer)).toContain('nationwide');
		expect(buildDeliveryInstructions(oem)).toBe('');
	});
});

describe('buildInventorySearchScopeGuidance', () => {
	it('OEM: offers to adjust the search within the selected brand', () => {
		expect(buildInventorySearchScopeGuidance(oem)).toBe(
			'If there are no matches, follow SYSTEM_CONSTRAINT and offer to adjust the search within the selected brand.',
		);
	});
	it('retailer: asks before broadening to other retailers', () => {
		expect(buildInventorySearchScopeGuidance(retailer)).toBe(
			'If there are no matches, follow SYSTEM_CONSTRAINT and ask before broadening shopping to other retailers.',
		);
	});
});

describe('withCatalogPhotoGuidance', () => {
	it('adds the default photo guidance and keeps existing doNotSay entries', () => {
		const constraint = withCatalogPhotoGuidance({ doNotSay: ['x'] });
		expect(constraint.photoGuidance).toBe(CATALOG_PHOTO_GUIDANCE);
		expect(constraint.doNotSay).toEqual(['x', CATALOG_WIDGET_DUPLICATION_DO_NOT_SAY]);
	});

	it('keeps photo guidance declared by the pack catalog constraint', () => {
		const constraint = withCatalogPhotoGuidance({ photoGuidance: 'Reference photos only.' });
		expect(constraint.photoGuidance).toBe('Reference photos only.');
		expect(withCatalogPhotoGuidance({ photoGuidance: ' ' }).photoGuidance).toBe(CATALOG_PHOTO_GUIDANCE);
	});
});
