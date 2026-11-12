import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import type { Appointment } from '@openauto/standards/scheduling';
import { StartUpdateWizardOutputSchema } from '@openauto/standards/scheduling/operations';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSchedulingStore, resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { testPack } from '../test-support/test-pack.js';
import { findSlot, text, withoutVehicles } from '../test-support/tool-helpers.js';

const DEALER = 'TD001';
const VIN = 'TESTVIN0000000001';

let client: Client;
let signIn: (id: string, scopes?: string[]) => void;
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

describe('start_update', () => {
	it('returns the model-safe structuredContent and the widget bootstrap _meta', async () => {
		await setup();
		signIn('cust-test-001');
		const result = await call('start_update');
		expect(result.isError).toBeFalsy();
		expect(() => StartUpdateWizardOutputSchema.parse(result.structuredContent)).not.toThrow();
		const sc = result.structuredContent as { SYSTEM_CONSTRAINT?: Record<string, unknown> };
		expect(sc.SYSTEM_CONSTRAINT?.wizardDrivesFlow).toBe(true);
		expect(sc).not.toHaveProperty('customer');
		expect(sc).not.toHaveProperty('vehicles');
		expect(text(result)).toBe('Update wizard ready.');
		expect(result._meta?.viewUUID).toEqual(expect.any(String));
		expect(result._meta?.customer).toMatchObject({ id: 'cust-test-001' });
		expect(result._meta?.vehicles).toHaveLength(2);
		expect(result._meta?.dealers).toHaveLength(3);
	});

	it('returns an auth challenge when the user is not authenticated or lacks the scheduling scope', async () => {
		await setup();
		expectAuthChallenge(await call('start_update'));
		signIn('cust-test-001', ['profile']);
		expectAuthChallenge(await call('start_update'));
	});

	it('returns a no-vehicles response when the customer has zero vehicles', async () => {
		await setup(withoutVehicles(testPack));
		signIn('cust-test-001');
		const result = await call('start_update');
		expect(result.isError).toBeFalsy();
		expect(
			(result.structuredContent as { SYSTEM_CONSTRAINT?: Record<string, unknown> }).SYSTEM_CONSTRAINT?.noVehiclesFound,
		).toBe(true);
		expect(text(result).toLowerCase()).toContain('no vehicles');
	});

	it('returns isError when userId has no matching customer', async () => {
		await setup();
		signIn('cust-does-not-exist');
		const result = await call('start_update');
		expect(result.isError).toBe(true);
		expect(result.structuredContent).toBeUndefined();
	});
});

describe('update_appointment', () => {
	let appointment: Appointment;

	beforeEach(async () => {
		await setup();
		signIn('cust-test-001');
		const appointmentTime = await findSlot(client, DEALER, '2027-01-04');
		appointment = await getSchedulingStore().create({
			dealerId: DEALER,
			appointmentDate: '2027-01-04',
			appointmentTime: appointmentTime ?? '',
			customer: { identifier: 'cust-test-001', name: { firstName: 'Taylor', lastName: 'Morgan' } },
			vehicle: { vin: VIN },
			serviceOperations: [{ opCodeID: 'SVC-002' }],
		});
	});

	const update = (updates: Record<string, unknown>, appointmentId = appointment.appointmentId) =>
		call('update_appointment', { appointmentId, dealerId: DEALER, updates });

	it('updates the appointment and the store reflects the change', async () => {
		const result = await update({ additionalComments: 'Please rotate the tires' });
		expect(result.isError, text(result)).toBeFalsy();
		expect(text(result)).toBe(`Appointment ${appointment.appointmentId} updated successfully.`);
		expect((result.structuredContent as { appointment: Appointment }).appointment.additionalComments).toBe(
			'Please rotate the tires',
		);
		const stored = await getSchedulingStore().getById(appointment.appointmentId);
		expect(stored?.additionalComments).toBe('Please rotate the tires');
		expect(stored?.vin).toBe(VIN);
		expect(stored?.dealerId).toBe(DEALER);
	});

	it('returns an auth challenge when the user is not authenticated or lacks the scheduling scope', async () => {
		signIn('cust-test-001', ['profile']);
		expectAuthChallenge(await update({ additionalComments: 'x' }));
	});

	it("returns the same not-found error for another user's appointment as for a missing one (IDOR)", async () => {
		signIn('cust-test-002');
		const foreign = await update({ additionalComments: 'forged' });
		const missing = await update({ additionalComments: 'forged' }, 'APT-MISSING');
		expect(foreign.isError).toBe(true);
		expect(text(foreign).replaceAll(appointment.appointmentId, 'ID')).toBe(
			text(missing).replaceAll('APT-MISSING', 'ID'),
		);
		const stored = await getSchedulingStore().getById(appointment.appointmentId);
		expect(stored?.additionalComments).toBeUndefined();
	});

	it('does not update a cancelled appointment', async () => {
		await getSchedulingStore().cancel(appointment.appointmentId);
		expect((await update({ additionalComments: 'late' })).isError).toBe(true);
	});

	it('does not update an appointment at another dealer id', async () => {
		const result = await call('update_appointment', {
			appointmentId: appointment.appointmentId,
			dealerId: 'TD002',
			updates: { additionalComments: 'x' },
		});
		expect(result.isError).toBe(true);
	});
});
