import type { GetSystemCapabilitiesOutput } from '@openautoforum/standards/capabilities/operations';
import { afterEach, describe, expect, it } from 'vitest';
import { buildCapabilities } from '../lib/capabilities-data.js';
import { getPackConfig, resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';

const ALL = ['serviceScheduler', 'inventory', 'productComparison'] as const;
let close: (() => Promise<void>) | undefined;

afterEach(async () => {
	await close?.();
	close = undefined;
	resetActivePack();
});

async function call(meta?: Record<string, unknown>) {
	const test = await createTestClient();
	close = test.close;
	const result = await test.client.callTool({
		name: 'get_system_capabilities',
		arguments: {},
		...(meta && { _meta: meta }),
	});
	return result.structuredContent as GetSystemCapabilitiesOutput;
}

describe('get_system_capabilities tool', () => {
	it('is registered with the real server and returns the enabled capabilities', async () => {
		const sc = await call();
		expect(sc.readable.map((e) => e.resource)).toEqual([
			'vehicle_catalog',
			'inventory',
			'dealers',
			'services',
			'customer',
			'scheduling',
		]);
		expect(sc.writable[0]?.tools).toEqual(['start_booking', 'start_update', 'start_cancellation']);
		expect(sc.summary.canWrite).toEqual(['service appointments (book, reschedule, cancel)']);
		expect(sc.summary.cannotModify).toEqual(
			expect.arrayContaining(['customer profile', 'vehicle records', 'dealer data', 'pricing']),
		);
	});

	it('exposes the tool as read-only', async () => {
		const test = await createTestClient();
		close = test.close;
		const { tools } = await test.client.listTools();
		const tool = tools.find((t) => t.name === 'get_system_capabilities');
		expect(tool?.annotations).toMatchObject({ readOnlyHint: true });
		expect(tools.map((t) => t.name)).not.toContain('_placeholder');
	});

	it('uses notices.simulatedInventory (localized) for the inventory entry when set', async () => {
		const en = await call();
		expect(en.readable.find((e) => e.resource === 'inventory')?.description).toBe(
			'Fictional demo stock with invented prices',
		);
		expect(en.summary.canRead).toContain('Fictional demo stock with invented prices');
		await close?.();
		const pt = await call({ 'openai/locale': 'pt-BR' });
		expect(pt.readable.find((e) => e.resource === 'inventory')?.description).toBe(
			'Estoque ficticio de demonstracao com precos inventados',
		);
	});

	it('uses the generic text when the pack declares no simulated-inventory notice', async () => {
		const test = await createTestClient();
		close = test.close;
		const config = { ...getPackConfig(), notices: {} };
		const generic = buildCapabilities([...ALL], 'en-US', config);
		const entry = generic.readable.find((e) => e.resource === 'inventory');
		expect(entry?.description).toBe('Live dealer stock with pricing, availability, and location filtering');
		expect(entry?.description).not.toContain('Fictional');
	});

	it('scopes capabilities to enabled modules', async () => {
		const test = await createTestClient();
		close = test.close;
		const scheduler = buildCapabilities(['serviceScheduler']);
		expect(scheduler.readable.map((e) => e.resource)).toEqual(['dealers', 'services', 'customer', 'scheduling']);
		const inventory = buildCapabilities(['inventory']);
		expect(inventory.writable).toEqual([]);
		expect(inventory.readable.flatMap((e) => e.tools)).not.toContain('get_appointments');
		expect(buildCapabilities([...ALL]).readable).toHaveLength(6);
	});

	it('advertises only the customer profile for a pack without owned vehicles', async () => {
		const test = await createTestClient();
		close = test.close;
		const config = { ...getPackConfig(), ownedVehicles: false };
		const capabilities = buildCapabilities(['inventory', 'productComparison'], 'en-US', config);
		const customer = capabilities.readable.find((e) => e.resource === 'customer');
		expect(customer).toEqual({
			resource: 'customer',
			description: 'Customer profile',
			tools: ['get_customer_profile'],
		});
		expect(capabilities.summary.canRead).toContain('customer profile');
		expect(capabilities.readable.flatMap((e) => e.tools)).not.toContain('get_customer_vehicles');
		expect(capabilities.readable.flatMap((e) => e.tools)).not.toContain('get_vehicle_details');
		const pt = buildCapabilities(['inventory'], 'pt-BR', config);
		expect(pt.readable.find((e) => e.resource === 'customer')?.description).toBe('Perfil do cliente');
		const es = buildCapabilities(['inventory'], 'es-MX', config);
		expect(es.readable.find((e) => e.resource === 'customer')?.description).toBe('Perfil del cliente');
	});
});
