import type { BrandPack } from '@openautoforum/brand-pack';
import { InventorySearchOutputSchema } from '@openautoforum/standards/vehicle/operations';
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

async function search(test: TestClient, args: Record<string, unknown> = {}) {
	const result = await test.client.callTool({ name: 'search_inventory', arguments: args });
	return { result, data: InventorySearchOutputSchema.parse(result.structuredContent) };
}

describe('search_inventory location through MCP', () => {
	it('uses the signed-in customer ZIP before the host location and keeps anonymous responses isolated', async () => {
		const test = await connect();
		test.signIn('cust-test-001');
		const profile = (await search(test)).data;
		expect(profile?.appliedFilters?.postalCode).toBe('10001');
		expect(profile?.results[0]?.dealer?.dealerId).toBe('TD001');
		expect(profile?.SYSTEM_CONSTRAINT).toMatchObject({
			locationSource: 'customerProfile',
			reuseAccountLocation: true,
			doNotAskForLocationAgain: true,
			onlyRecommendBrand: true,
		});
		expect(profile?.SYSTEM_CONSTRAINT).not.toHaveProperty('retailerScope');
		const explicit = (await search(test, { postalCode: '10001' })).data;
		expect(explicit?.results).toEqual(profile?.results);
		const other = (await search(test, { postalCode: '94105' })).data;
		expect(other?.results[0]?.dealer?.dealerId).toBe('TD002');
		const empty = (await search(test, { maxPrice: 1 })).data;
		expect(empty?.appliedFilters?.postalCode).toBe('10001');
		expect(empty?.SYSTEM_CONSTRAINT).toMatchObject({ noResults: true, doNotAskForLocationAgain: true });

		const result = await test.client.callTool({ name: 'search_inventory', arguments: {} });
		expect((result.content as { text: string }[])[0]?.text).toContain('ZIP code in your account profile');

		test.signIn('');
		const anonymous = (await search(test)).data;
		expect(anonymous?.appliedFilters?.postalCode).toBeUndefined();
		for (const key of ['locationSource', 'reuseAccountLocation', 'doNotAskForLocationAgain'])
			expect(anonymous?.SYSTEM_CONSTRAINT).not.toHaveProperty(key);
	});

	it('keeps the retailer posture for a retailer pack', async () => {
		const pack: BrandPack = {
			...testPack,
			config: { ...testPack.config, kind: 'retailer', makes: ['Example Motors'] },
		};
		const test = await connect(pack);
		const { data } = await search(test, { maxPrice: 1 });
		expect(data?.SYSTEM_CONSTRAINT).toMatchObject({
			noResults: true,
			retailerScope: 'Example Motors',
			onlyRecommendReturnedInventory: true,
			externalSearchRequiresUserConsent: true,
		});
	});
});
