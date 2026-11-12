import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { BookAppointmentOutputSchema, StartBookingOutputSchema } from '@openauto/standards/scheduling/operations';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { testPack } from '../test-support/test-pack.js';
import { findSlot, text, withoutVehicles } from '../test-support/tool-helpers.js';

let closeClient: (() => Promise<void>) | undefined;
let signIn: (id: string) => void;

async function setup(pack = testPack): Promise<Client> {
	const harness = await createTestClient(pack);
	closeClient = harness.close;
	signIn = harness.signIn;
	return harness.client;
}

afterEach(async () => {
	await closeClient?.();
	closeClient = undefined;
	resetActivePack();
	vi.useRealTimers();
});

describe('start_booking', () => {
	const start = (client: Client, args: Record<string, unknown> = {}) =>
		client.callTool({ name: 'start_booking', arguments: args });

	it('returns the model-safe structuredContent and the widget bootstrap _meta', async () => {
		const client = await setup();
		signIn('cust-test-001');
		const result = await start(client);
		expect(result.isError).toBeFalsy();
		expect(() => StartBookingOutputSchema.parse(result.structuredContent)).not.toThrow();
		const sc = result.structuredContent as { SYSTEM_CONSTRAINT?: Record<string, unknown> };
		expect(sc.SYSTEM_CONSTRAINT?.wizardDrivesFlow).toBe(true);
		expect(sc).not.toHaveProperty('customer');
		expect(sc).not.toHaveProperty('vehicles');
		expect(text(result)).toBe('Booking wizard ready. You have 2 vehicle(s) available.');
		expect(result._meta?.viewUUID).toEqual(expect.any(String));
		expect(result._meta?.customer).toMatchObject({ id: 'cust-test-001' });
		expect(result._meta?.vehicles).toHaveLength(2);
		expect(result._meta?.preferredDealerId).toBe('TD001');
	});

	it.each([
		[{ modelName: 'Lumora One' }, 'cust-test-002', 'TESTVIN0000000002'],
		[{ vin: 'testvin0000000003' }, 'cust-test-001', 'TESTVIN0000000003'],
		[{ modelName: 'Kestrix', year: 2020 }, 'cust-test-001', 'TESTVIN0000000003'],
		[{ modelName: ' kestrix ', make: 'example motors', year: 2022 }, 'cust-test-001', 'TESTVIN0000000001'],
		// Ambiguous or insufficient context never selects a vehicle.
		[{ modelName: 'Kestrix' }, 'cust-test-001', undefined],
		[{}, 'cust-test-001', undefined],
		[{ make: 'Example Motors' }, 'cust-test-001', undefined],
		[{ year: 2022 }, 'cust-test-001', undefined],
		[{ modelName: 'Lumora One' }, 'cust-test-001', undefined],
		[{ modelName: 'Kestrix', year: 2019 }, 'cust-test-001', undefined],
		[{ vin: 'TESTVIN0000000001', modelName: 'Lumora One' }, 'cust-test-001', undefined],
		[{ vin: 'TESTVIN0000000003', year: 2022 }, 'cust-test-001', undefined],
	])('validates conversation vehicle %j for %s', async (vehicleContext, customer, expectedVin) => {
		const client = await setup();
		signIn(customer);
		const result = await start(client, { vehicleContext });
		expect(result.isError).toBeFalsy();
		expect(result._meta?.selectedVehicleVin).toBe(expectedVin);
		expect(result.structuredContent).not.toHaveProperty('selectedVehicleVin');
	});

	it('returns isError when userId has no matching customer', async () => {
		const client = await setup();
		signIn('cust-does-not-exist');
		const result = await start(client);
		expect(result.isError).toBe(true);
		expect(result.structuredContent).toBeUndefined();
	});

	it('returns a text-only response when the customer has zero vehicles', async () => {
		const client = await setup(withoutVehicles(testPack));
		signIn('cust-test-001');
		const result = await start(client);
		expect(result.isError).toBeFalsy();
		expect(
			(result.structuredContent as { SYSTEM_CONSTRAINT?: Record<string, unknown> }).SYSTEM_CONSTRAINT?.noVehiclesFound,
		).toBe(true);
		expect(text(result).toLowerCase()).toContain('no vehicles');
	});
});

describe('book_appointment', () => {
	async function bookingPayload(client: Client) {
		const appointmentTime = await findSlot(client, 'TD001', '2026-01-05');
		return {
			dealerId: 'TD001',
			appointmentDate: '2026-01-05',
			appointmentTime,
			customer: { identifier: 'cust-test-001', name: { firstName: 'Taylor', lastName: 'Morgan' } },
			vehicle: { vin: 'TESTVIN0000000001' },
			serviceOperations: [{ opCodeID: 'SVC-001' }],
		};
	}

	async function setupSignedIn() {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
		const client = await setup();
		signIn('cust-test-001');
		return { client, payload: await bookingPayload(client) };
	}

	type AppointmentResult = {
		appointment: { appointmentId: string; confirmationNumber: string; status: string; vin: string; dealerId: string };
	};

	it('creates an appointment with the expected fields and a confirmation message', async () => {
		const { client, payload } = await setupSignedIn();
		const result = await client.callTool({ name: 'book_appointment', arguments: payload });
		expect(result.isError, text(result)).toBeFalsy();
		expect(() => BookAppointmentOutputSchema.parse(result.structuredContent)).not.toThrow();
		const { appointment } = result.structuredContent as AppointmentResult;
		expect(appointment.appointmentId).toMatch(/^APT-/);
		expect(appointment.confirmationNumber).toMatch(/^CONF-/);
		expect(appointment.status).toBe('SCHEDULED');
		expect(appointment.vin).toBe('TESTVIN0000000001');
		expect(appointment.dealerId).toBe('TD001');
		expect(text(result)).toBe(`Appointment booked. Confirmation: ${appointment.confirmationNumber}`);
	});

	it('each call produces a unique appointmentId', async () => {
		const { client, payload } = await setupSignedIn();
		const ids = new Set<string>();
		for (let i = 0; i < 2; i++) {
			const result = await client.callTool({ name: 'book_appointment', arguments: payload });
			ids.add((result.structuredContent as AppointmentResult).appointment.appointmentId);
		}
		expect(ids.size).toBe(2);
	});

	it('requires authentication', async () => {
		const client = await setup();
		const result = await client.callTool({
			name: 'book_appointment',
			arguments: {
				dealerId: 'TD001',
				appointmentDate: '2026-01-05',
				appointmentTime: '09:00',
				customer: { identifier: 'cust-test-001', name: { firstName: 'Taylor', lastName: 'Morgan' } },
				vehicle: { vin: 'TESTVIN0000000001' },
				serviceOperations: [{ opCodeID: 'SVC-001' }],
			},
		});
		expect(result.isError).toBe(true);
		expect(text(result).toLowerCase()).toContain('authentication required');
	});
});
