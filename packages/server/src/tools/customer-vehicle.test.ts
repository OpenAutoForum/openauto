import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { testPack } from '../test-support/test-pack.js';
import { text } from '../test-support/tool-helpers.js';

let client: Client;
let signIn: (id: string) => void;
let close: () => Promise<void>;

beforeEach(async () => {
	({ client, signIn, close } = await createTestClient());
});
afterEach(async () => {
	await close();
	resetActivePack();
});

const call = (name: string, args: Record<string, unknown> = {}) => client.callTool({ name, arguments: args });

describe('get_customer_profile', () => {
	it('maps the pack customer to the standard profile', async () => {
		signIn('cust-test-001');
		const result = await call('get_customer_profile');
		expect(result.isError).toBeFalsy();
		expect(result.structuredContent).toMatchObject({
			customerKey: 'cust-test-001',
			name: { firstName: 'Taylor', lastName: 'Morgan' },
			contactMethods: [
				{ type: 'email', value: 'taylor.morgan@example.com' },
				{ type: 'phone', value: '+1-555-0101' },
			],
			address: { city: 'Springfield', state: 'NY', country: 'US', postalCode: '10001' },
			preferredDealerId: 'TD001',
		});
		expect(text(result)).toBe('Profile loaded for Taylor Morgan.');
		expect((result.structuredContent as { SYSTEM_CONSTRAINT: unknown }).SYSTEM_CONSTRAINT).toEqual({
			onlyOfferFor: ['scheduling appointments', 'explaining services'],
		});
	});

	it('offers only shopping follow-ups when the scheduler is not enabled', async () => {
		await close();
		resetActivePack();
		({ client, signIn, close } = await createTestClient(testPack, { modules: 'inventory' }));
		signIn('cust-test-001');
		const result = await call('get_customer_profile');
		expect(result.isError).toBeFalsy();
		expect((result.structuredContent as { SYSTEM_CONSTRAINT: unknown }).SYSTEM_CONSTRAINT).toEqual({
			onlyOfferFor: ['browsing inventory', 'finding dealers'],
		});
		const es = await client.callTool({
			name: 'get_customer_profile',
			arguments: {},
			_meta: { 'openai/locale': 'es-MX' },
		});
		expect((es.structuredContent as { SYSTEM_CONSTRAINT: unknown }).SYSTEM_CONSTRAINT).toEqual({
			onlyOfferFor: ['consultar el inventario', 'encontrar concesionarios'],
		});
	});

	it('returns not found for an unknown account', async () => {
		signIn('cust-missing');
		const result = await call('get_customer_profile');
		expect(result.isError).toBe(true);
		expect(text(result)).toContain('No account found');
	});
});

describe('get_customer_vehicles', () => {
	it("lists only the signed-in customer's vehicles", async () => {
		signIn('cust-test-001');
		const result = await call('get_customer_vehicles');
		const { vehicles, count } = result.structuredContent as {
			vehicles: { vin: string; isPrimary: boolean }[];
			count: number;
		};
		expect(count).toBe(2);
		expect(vehicles.map((v) => v.vin).sort()).toEqual(['TESTVIN0000000001', 'TESTVIN0000000003']);
		expect(vehicles.find((v) => v.vin === 'TESTVIN0000000001')?.isPrimary).toBe(true);
		expect(text(result)).toBe('You have 2 vehicle(s) on file.');
	});

	it('is exposed with the vehicle-list widget and the vehicles scope', async () => {
		const tool = (await client.listTools()).tools.find((t) => t.name === 'get_customer_vehicles');
		expect(tool?._meta?.ui).toMatchObject({ resourceUri: 'ui://widget/vehicle-list.html' });
		expect(tool?._meta?.securitySchemes).toEqual([{ type: 'oauth2', scopes: ['vehicles'] }]);
	});
});

describe('get_vehicle_details', () => {
	it('returns an owned vehicle', async () => {
		signIn('cust-test-002');
		const result = await call('get_vehicle_details', { vehicleKey: 'TESTVIN0000000002' });
		expect(result.structuredContent).toMatchObject({
			vin: 'TESTVIN0000000002',
			model: 'Lumora One',
			modelYear: '2024',
		});
		expect(text(result)).toBe('2024 Example Motors Lumora One loaded.');
	});

	it("does not reveal another customer's vehicle", async () => {
		signIn('cust-test-002');
		const owned = await call('get_vehicle_details', { vehicleKey: 'TESTVIN0000000001' });
		const unknown = await call('get_vehicle_details', { vehicleKey: 'TESTVIN0000009999' });
		expect(owned.isError).toBe(true);
		expect(unknown.isError).toBe(true);
	});
});
