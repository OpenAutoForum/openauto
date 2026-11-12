import { ListToolsResultSchema } from '@modelcontextprotocol/sdk/types.js';
import type { BrandPack } from '@openauto/brand-pack';
import { InventoryGetListingOutputSchema } from '@openauto/standards/vehicle/operations';
import { afterEach, describe, expect, it } from 'vitest';
import { resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { testPack } from '../test-support/test-pack.js';

type TestClient = Awaited<ReturnType<typeof createTestClient>>;

const open: TestClient[] = [];
afterEach(async () => {
	while (open.length) await open.pop()?.close();
	resetActivePack();
});

async function connect(pack: BrandPack = testPack): Promise<TestClient> {
	const test = await createTestClient(pack);
	open.push(test);
	return test;
}

async function listing(test: TestClient, vehicleKey: string) {
	const result = await test.client.callTool({ name: 'get_inventory_listing', arguments: { vehicleKey } });
	return { result, data: InventoryGetListingOutputSchema.parse(result.structuredContent) };
}

function withConfig(pack: BrandPack, config: Partial<BrandPack['config']>): BrandPack {
	return { ...pack, config: { ...pack.config, ...config } };
}

describe('get_inventory_listing', () => {
	it('exposes listing details to model and widget and reports an unknown key as an error', async () => {
		const test = await connect();
		const { tools } = await test.client.request({ method: 'tools/list' }, ListToolsResultSchema);
		const tool = tools.find((t) => t.name === 'get_inventory_listing');
		expect(tool?._meta?.ui).toMatchObject({ visibility: ['model', 'app'] });
		expect(tool?.annotations?.readOnlyHint).toBe(true);
		expect(tool?.title).toBe('Example Motors Vehicle Details');
		const missing = await test.client.callTool({
			name: 'get_inventory_listing',
			arguments: { vehicleKey: 'does-not-exist' },
		});
		expect(missing.isError).toBe(true);
	});

	it('returns the listing, photos and matching seller for a stocked vehicle', async () => {
		const test = await connect();
		const { result, data } = await listing(test, 'test-inv-001');
		expect(result.isError).toBeFalsy();
		expect(data.vehicleIdentifier).toMatchObject({ make: 'Example Motors', model: 'Kestrix', trim: 'Touring' });
		expect(data.listingHref).toBe('https://listings.example.com/vehicles/test-inv-1');
		expect(data.vehicleMedias?.map((media) => media.mediaHref)).toEqual(['https://images.example.com/inventory/1.jpg']);
		expect(data.dealer?.dealerName).toBe('Rivertown Example Motors');
		expect(data.SYSTEM_CONSTRAINT).toMatchObject({
			widgetRendersVehicleDetails: true,
			answerExplicitDetailQuestions: true,
			onlyRecommendBrand: true,
		});
		expect(data.SYSTEM_CONSTRAINT?.photoGuidance).toContain('Do not call image search');
		const text = (result.content as { text: string }[]).map((block) => block.text).join('\n');
		expect(text).toContain('https://listings.example.com/vehicles/test-inv-1');
		expect(text).toContain('https://images.example.com/inventory/1.jpg');
	});

	it('labels OEM prices MSRP (new) or Retail (used)', async () => {
		const test = await connect();
		const fresh = (await listing(test, 'test-inv-001')).data.vehiclePriceSummaries?.[0];
		expect(fresh?.vehiclePriceName).toBe('MSRP');
		expect(fresh?.price?.priceTypes).toEqual(['MSRP']);
		const used = (await listing(test, 'test-inv-003')).data;
		expect(used.vehiclePriceSummaries?.[0]?.vehiclePriceName).toBe('Retail');
		expect(used.odometer?.uom).toBe('mi');
	});

	it('labels the price "Listing price" with a LIST type, and adds snapshot disclosure, for a retailer pack', async () => {
		const pack = withConfig(testPack, {
			kind: 'retailer',
			inventorySnapshot: { asOf: '2026-01-15', listingHost: 'listings.example.com' },
		});
		const test = await connect(pack);
		const { data } = await listing(test, 'test-inv-001');
		expect(data.vehiclePriceSummaries?.[0]?.vehiclePriceName).toBe('Listing price');
		expect(data.vehiclePriceSummaries?.[0]?.price?.priceTypes).toEqual(['LIST']);
		expect(data.SYSTEM_CONSTRAINT?.inventoryIsLive).toBe(false);
		expect(data.SYSTEM_CONSTRAINT).toMatchObject({ retailerScope: 'Example Motors' });
	});

	it('returns market-configured currency and odometer unit from the provider data', async () => {
		const [template] = (await testPack.providers.inventory?.list()) ?? [];
		const vehicle = {
			...template,
			vehicleKey: 'metric-001',
			price: { value: 400000, displayValue: 'MXN 400,000', currencyCode: 'MXN' },
			odometer: { value: 18000, uom: 'km', display: '18,000 km' },
		};
		const pack: BrandPack = {
			...testPack,
			providers: {
				...testPack.providers,
				inventory: {
					list: async () => [vehicle],
					findByKey: async (key) => (key === vehicle.vehicleKey ? vehicle : undefined),
				},
			},
		};
		const { data } = await listing(await connect(pack), 'metric-001');
		expect(data.odometer?.uom).toBe('km');
		expect(data.vehiclePriceSummaries?.[0]?.price?.currencyCode).toBe('MXN');
	});

	it('applies productCatalogConstraint only when applyCatalogConstraintToInventory is true', async () => {
		const variant = (apply: boolean) =>
			withConfig(testPack, {
				policy: {
					...testPack.config.policy,
					productCatalogConstraint: { catalogIsInventory: false, demoCatalogMarker: 'catalog-constraint-applied' },
					applyCatalogConstraintToInventory: apply,
				},
			});
		const on = await connect(variant(true));
		expect((await listing(on, 'test-inv-001')).data.SYSTEM_CONSTRAINT).toMatchObject({
			demoCatalogMarker: 'catalog-constraint-applied',
		});
		const off = await connect(variant(false));
		expect((await listing(off, 'test-inv-001')).data.SYSTEM_CONSTRAINT).not.toHaveProperty('demoCatalogMarker');
	});
});
