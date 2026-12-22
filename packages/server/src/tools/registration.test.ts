import type { BrandPack } from '@openautoforum/brand-pack';
import { afterEach, describe, expect, it } from 'vitest';
import { resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { testPack } from '../test-support/test-pack.js';

const CUSTOMER_AND_DEALER = ['get_customer_profile', 'get_customer_vehicles', 'get_vehicle_details', 'search_dealers'];
const SCHEDULER = [
	'get_service_operations',
	'get_booking_options',
	'get_available_time_slots',
	'get_appointments',
	'start_booking',
	'book_appointment',
	'start_cancellation',
	'cancel_appointment',
	'start_update',
	'update_appointment',
];

afterEach(() => resetActivePack());

async function toolNames(modules?: string) {
	const { client, close } = await createTestClient(undefined, modules ? { modules } : {});
	try {
		return (await client.listTools()).tools.map((tool) => tool.name);
	} finally {
		await close();
	}
}

describe('tool registration by module', () => {
	it('registers every customer, dealer and scheduling tool when serviceScheduler is enabled', async () => {
		expect(await toolNames('serviceScheduler')).toEqual(
			expect.arrayContaining(['get_system_capabilities', ...CUSTOMER_AND_DEALER, ...SCHEDULER]),
		);
	});

	it('registers customer and dealer tools but no scheduling tools for inventory only', async () => {
		const names = await toolNames('inventory');
		expect(names).toEqual(expect.arrayContaining(CUSTOMER_AND_DEALER));
		for (const tool of SCHEDULER) expect(names).not.toContain(tool);
	});

	it('registers neither group for productComparison only', async () => {
		const names = await toolNames('productComparison');
		for (const tool of [...CUSTOMER_AND_DEALER, ...SCHEDULER]) expect(names).not.toContain(tool);
	});

	it('registers the customer profile but no owned-vehicle tool or widget for a pack without owned vehicles', async () => {
		const pack: BrandPack = {
			...testPack,
			config: { ...testPack.config, ownedVehicles: false, modules: ['inventory', 'productComparison'] },
		};
		const { client, close } = await createTestClient(pack);
		try {
			const names = (await client.listTools()).tools.map((tool) => tool.name);
			expect(names).toEqual(expect.arrayContaining(['get_customer_profile', 'search_dealers', 'search_inventory']));
			for (const tool of ['get_customer_vehicles', 'get_vehicle_details', ...SCHEDULER]) {
				expect(names).not.toContain(tool);
			}
			const uris = (await client.listResources()).resources.map((resource) => resource.uri);
			expect(uris).toContain('ui://widget/dealer-list.html');
			expect(uris).not.toContain('ui://widget/vehicle-list.html');
			const tools = (await client.listTools()).tools;
			expect(tools.find((tool) => tool.name === 'get_customer_profile')?.description).toBe(
				'Fetches the authenticated customer profile: customerKey, name, contactMethods, address and optional preferredDealerId.',
			);
		} finally {
			await close();
		}
	});

	it('keeps the destructive and app-only visibility metadata of the cancellation tools', async () => {
		const { client, close } = await createTestClient();
		try {
			const tools = (await client.listTools()).tools;
			const start = tools.find((t) => t.name === 'start_cancellation');
			const cancel = tools.find((t) => t.name === 'cancel_appointment');
			expect(start?.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true, openWorldHint: false });
			expect(start?._meta?.ui).toMatchObject({
				resourceUri: 'ui://widget/cancellation-wizard.html',
				visibility: ['model', 'app'],
			});
			expect(cancel?.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true, openWorldHint: false });
			expect(cancel?._meta?.ui).toEqual({ visibility: ['app'] });
		} finally {
			await close();
		}
	});
});
