import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StartCancellationOutputSchema } from '@openauto/standards/scheduling/operations';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSchedulingStore, resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { testPack } from '../test-support/test-pack.js';
import { text, withoutVehicles } from '../test-support/tool-helpers.js';

const booking = {
	dealerId: 'TD001',
	appointmentDate: '2027-01-04',
	appointmentTime: '09:00',
	customer: { identifier: 'cust-test-001', name: { firstName: 'Taylor', lastName: 'Morgan' } },
	vehicle: { vin: 'TESTVIN0000000001' },
	serviceOperations: [{ opCodeID: 'SVC-001' }],
};

let client: Client;
let signIn: (id: string) => void;
let close: () => Promise<void>;

async function setup(pack = testPack) {
	({ client, signIn, close } = await createTestClient(pack));
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
});
afterEach(async () => {
	await close();
	resetActivePack();
	vi.useRealTimers();
});

const call = (name: string, args: Record<string, unknown> = {}) => client.callTool({ name, arguments: args });
const expectAuthChallenge = (result: Awaited<ReturnType<typeof call>>) => {
	expect(result.isError).toBe(true);
	expect(text(result).toLowerCase()).toContain('authentication required');
};
const activeAppointments = async () =>
	(
		(await call('get_appointments', { dealerId: booking.dealerId, vin: booking.vehicle.vin })).structuredContent as {
			appointments: unknown[];
		}
	).appointments;

describe('start_cancellation', () => {
	it('returns cancellation wizard bootstrap data for the authenticated customer', async () => {
		await setup();
		signIn('cust-test-001');
		const result = await call('start_cancellation');
		expect(result.isError).toBeFalsy();
		expect(result.structuredContent).toMatchObject({
			SYSTEM_CONSTRAINT: { wizardDrivesFlow: true, cancellationIsPermanent: true },
		});
		expect(text(result)).toContain('cancellation wizard is ready');
		expect(() => StartCancellationOutputSchema.parse(result.structuredContent)).not.toThrow();
		const sc = result.structuredContent as Record<string, unknown>;
		expect(sc).not.toHaveProperty('customer');
		expect(sc).not.toHaveProperty('vehicles');
		expect(result._meta?.viewUUID).toEqual(expect.any(String));
		expect(result._meta?.customer).toMatchObject({ customerKey: 'cust-test-001' });
		expect(result._meta?.vehicles).toHaveLength(2);
		expect(result._meta?.dealers).toHaveLength(3);
	});

	it('returns an auth challenge when the user is not authenticated', async () => {
		await setup();
		expectAuthChallenge(await call('start_cancellation'));
	});

	it('returns a no-vehicles response when the customer has zero vehicles', async () => {
		await setup(withoutVehicles(testPack));
		signIn('cust-test-001');
		const result = await call('start_cancellation');
		expect(result.isError).toBeFalsy();
		expect(
			(result.structuredContent as { SYSTEM_CONSTRAINT?: Record<string, unknown> }).SYSTEM_CONSTRAINT?.noVehiclesFound,
		).toBe(true);
		expect(text(result).toLowerCase()).toContain('no vehicles');
	});

	it('returns isError when userId has no matching customer', async () => {
		await setup();
		signIn('cust-does-not-exist');
		const result = await call('start_cancellation');
		expect(result.isError).toBe(true);
		expect(result.structuredContent).toBeUndefined();
	});
});

describe('cancel_appointment', () => {
	const cancel = (appointmentId: string, dealerId = booking.dealerId) =>
		call('cancel_appointment', { appointmentId, dealerId });

	beforeEach(async () => {
		await setup();
		signIn('cust-test-001');
	});

	it('marks an appointment cancelled and removes it from active appointment results', async () => {
		const appointment = await getSchedulingStore().create(booking);
		const result = await cancel(appointment.appointmentId);
		expect(result.structuredContent).toMatchObject({ success: true });
		expect(text(result)).toBe(`Appointment ${appointment.appointmentId} has been cancelled.`);
		expect(await activeAppointments()).toHaveLength(0);
	});

	it('does not cancel appointments for the wrong dealer', async () => {
		const appointment = await getSchedulingStore().create(booking);
		expect((await cancel(appointment.appointmentId, 'WRONG')).isError).toBe(true);
		expect((await cancel(appointment.appointmentId, 'TD002')).isError).toBe(true);
		expect(await activeAppointments()).toHaveLength(1);
	});

	it('does not cancel appointments owned by another user', async () => {
		const appointment = await getSchedulingStore().create(booking);
		signIn('cust-test-002');
		expect((await cancel(appointment.appointmentId)).isError).toBe(true);
		expect((await getSchedulingStore().getById(appointment.appointmentId))?.status).toBe('SCHEDULED');
	});

	it('returns an auth challenge when the user is not authenticated', async () => {
		await close();
		await setup();
		expectAuthChallenge(await cancel('APT-12345678'));
	});

	it('does not cancel past appointments', async () => {
		const appointment = await getSchedulingStore().create({ ...booking, appointmentDate: '2020-01-01' });
		expect((await cancel(appointment.appointmentId)).isError).toBe(true);
		expect((await getSchedulingStore().getById(appointment.appointmentId))?.status).toBe('SCHEDULED');
	});

	it('returns isError for a non-existent appointment ID', async () => {
		const result = await cancel('APT-NONEXISTENT');
		expect(result.isError).toBe(true);
		expect(result.structuredContent).toBeUndefined();
	});
});
