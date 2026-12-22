import type { Client } from '@modelcontextprotocol/client';
import type { Appointment } from '@openautoforum/standards/scheduling';
import type { BookAppointmentInput } from '@openautoforum/standards/scheduling/operations';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSchedulingStore, resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { findSlot, text } from '../test-support/tool-helpers.js';

const DEALER = 'TD001';
const GAS_VIN = 'TESTVIN0000000001';
const EV_VIN = 'TESTVIN0000000002';

const booking: BookAppointmentInput = {
	dealerId: DEALER,
	appointmentDate: '2027-01-04',
	appointmentTime: '09:00',
	customer: {
		identifier: 'forged-account',
		name: { firstName: 'Forged', lastName: 'Identity' },
		contactMethods: [{ type: 'email', value: 'forged@example.invalid' }],
	},
	vehicle: { vin: GAS_VIN },
	serviceOperations: [{ opCodeID: 'SVC-001', price: 0, opCodeDescription: 'Forged service' }],
};

let client: Client;
let signIn: (id: string, scopes?: string[]) => void;
let close: () => Promise<void>;

async function call(name: string, args: Record<string, unknown> = {}) {
	return client.callTool({ name, arguments: args });
}

async function book(overrides: Partial<BookAppointmentInput> = {}) {
	const result = await call('book_appointment', { ...booking, ...overrides });
	expect(result.isError, text(result)).toBeFalsy();
	return (result.structuredContent as { appointment: Appointment }).appointment;
}

// The store keeps canonical service data (e.g. engine requirements) that the output schema strips.
async function expectUnchanged(appointment: Appointment) {
	const stored = await getSchedulingStore().getById(appointment.appointmentId);
	expect(stored).toMatchObject(appointment);
}

const appointmentsOf = async (vin: string) =>
	(
		(await call('get_appointments', { dealerId: DEALER, vin })).structuredContent as {
			appointments: Appointment[];
		}
	).appointments;

describe('protected scheduler lifecycle', () => {
	beforeEach(async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
		({ client, signIn, close } = await createTestClient());
		signIn('cust-test-001');
		booking.appointmentTime = (await findSlot(client, DEALER, booking.appointmentDate)) ?? '';
		expect(booking.appointmentTime).not.toBe('');
	});
	afterEach(async () => {
		await close();
		resetActivePack();
		vi.useRealTimers();
	});

	it('books canonical identity/contact/prices, reads, updates and cancels while preserving dealer timezone', async () => {
		const appointment = await book();
		expect(appointment.customer?.identifier).toBe('cust-test-001');
		expect(appointment.customer?.name?.firstName).toBe('Taylor');
		expect(JSON.stringify(appointment)).not.toContain('forged');
		expect(appointment.serviceOperations?.[0]?.price).toBeGreaterThan(0);
		expect(appointment.appointmentTimezone).toBe('America/New_York');
		expect(await appointmentsOf(GAS_VIN)).toHaveLength(1);
		const updated = await call('update_appointment', {
			appointmentId: appointment.appointmentId,
			dealerId: DEALER,
			updates: { additionalComments: 'Please check tires' },
		});
		expect(updated.isError).toBeFalsy();
		expect((updated.structuredContent as { appointment: Appointment }).appointment.appointmentTimezone).toBe(
			'America/New_York',
		);
		const cancelled = await call('cancel_appointment', { appointmentId: appointment.appointmentId, dealerId: DEALER });
		expect(cancelled.isError).toBeFalsy();
		expect(await getSchedulingStore().getById(appointment.appointmentId)).toBeUndefined();
	});

	it('keeps pack-internal service flags out of stored appointments, on book and update', async () => {
		const appointment = await book();
		const stored = await getSchedulingStore().getById(appointment.appointmentId);
		expect(stored?.serviceOperations?.length).toBeGreaterThan(0);
		for (const op of stored?.serviceOperations ?? []) expect(op).not.toHaveProperty('requiresCombustionEngine');
		const updated = await call('update_appointment', {
			appointmentId: appointment.appointmentId,
			dealerId: DEALER,
			updates: { serviceOperations: [{ opCodeID: 'SVC-005' }] },
		});
		expect(updated.isError, text(updated)).toBeFalsy();
		const after = await getSchedulingStore().getById(appointment.appointmentId);
		expect(after?.serviceOperations?.[0]?.opCodeID).toBe('SVC-005');
		for (const op of after?.serviceOperations ?? []) expect(op).not.toHaveProperty('requiresCombustionEngine');
	});

	it('exercises the auth path through the real server with a signed-in customer', async () => {
		const profile = await call('get_customer_profile');
		expect(profile.isError).toBeFalsy();
		expect(profile.structuredContent).toMatchObject({
			customerKey: 'cust-test-001',
			name: { firstName: 'Taylor', lastName: 'Morgan' },
		});
		const vehicles = await call('get_customer_vehicles');
		expect((vehicles.structuredContent as { count: number }).count).toBe(2);
	});

	it.each(['start_booking', 'start_update', 'start_cancellation', 'get_customer_profile', 'get_customer_vehicles'])(
		'%s requires authentication',
		async (name) => {
			const anonymous = await createTestClient();
			try {
				const result = await anonymous.client.callTool({ name, arguments: {} });
				expect(result.isError).toBe(true);
				expect(text(result).toLowerCase()).toContain('authentication required');
			} finally {
				await anonymous.close();
			}
		},
	);

	it.each([
		'start_booking',
		'start_update',
		'start_cancellation',
		'get_customer_profile',
		'get_customer_vehicles',
		'get_vehicle_details',
		'get_service_operations',
		'get_available_time_slots',
		'get_appointments',
		'book_appointment',
		'update_appointment',
		'cancel_appointment',
	])('%s rejects a token without the required scope', async (name) => {
		signIn('cust-test-001', ['openid']);
		const result = await call(name, {
			...booking,
			appointmentId: 'APT-1',
			vehicleKey: GAS_VIN,
			startDate: '2027-01-04',
			endDate: '2027-01-04',
			vin: GAS_VIN,
			updates: {},
		});
		expect(result.isError).toBe(true);
		expect(text(result).toLowerCase()).toContain('authentication required');
	});

	it('rejects unauthenticated booking', async () => {
		const anonymous = await createTestClient();
		try {
			expect((await anonymous.client.callTool({ name: 'book_appointment', arguments: booking })).isError).toBe(true);
		} finally {
			await anonymous.close();
		}
	});

	it.each([
		{ dealerId: 'external-dealer' },
		{ vehicle: { vin: 'TESTVIN0000009999' } },
		{ vehicle: { vin: EV_VIN } },
		{ serviceOperations: [{ opCodeID: 'FOREIGN-SERVICE' }] },
		{ transport: { code: 'FOREIGN-TRANSPORT' } },
		{ advisor: { advisorId: 'FOREIGN-ADVISOR' } },
		{ appointmentDate: '2027-02-30' },
		{ appointmentDate: '2020-01-01' },
		{ appointmentDate: '2027-01-03' },
		{ appointmentTime: '25:00' },
		{ appointmentTime: '08:17' },
		{ appointmentTime: '23:00' },
	])('rejects invalid booking context %j', async (changes) => {
		expect((await call('book_appointment', { ...booking, ...changes })).isError).toBe(true);
		expect(await appointmentsOf(GAS_VIN)).toHaveLength(0);
	});

	it('booking a combustion-only service for the test EV is rejected with the compatibility error', async () => {
		signIn('cust-test-002');
		const evBooking = { ...booking, vehicle: { vin: EV_VIN } };
		const evTime = await findSlot(client, DEALER, booking.appointmentDate);
		const combustionOnly = await call('book_appointment', { ...evBooking, appointmentTime: evTime });
		expect(combustionOnly.isError).toBe(true);
		expect(text(combustionOnly)).toContain('booking_failed');
		expect(text(combustionOnly)).toContain('Please check the information provided and try again.');
		expect(await appointmentsOf(EV_VIN)).toHaveLength(0);

		const compatible = await call('book_appointment', {
			...evBooking,
			appointmentTime: evTime,
			serviceOperations: [{ opCodeID: 'SVC-002' }],
		});
		expect(compatible.isError, text(compatible)).toBeFalsy();
		expect(await appointmentsOf(EV_VIN)).toHaveLength(1);
	});

	it('does not offer combustion-only services for the test EV', async () => {
		signIn('cust-test-002');
		const services = async (vin: string) =>
			(
				(await call('get_service_operations', { dealerId: DEALER, vin })).structuredContent as {
					serviceOperations: { opCodeID: string }[];
				}
			).serviceOperations.map((s) => s.opCodeID);
		const ev = await services(EV_VIN);
		expect(ev).not.toContain('SVC-001');
		expect(ev).not.toContain('SVC-005');
		expect(ev).toContain('SVC-002');
		signIn('cust-test-001');
		expect(await services(GAS_VIN)).toEqual(expect.arrayContaining(['SVC-001', 'SVC-005']));
		signIn('cust-test-002');
		const options = await call('get_booking_options', { dealerId: DEALER, vin: EV_VIN, opCodeIDs: ['SVC-001'] });
		expect(options.isError).toBe(true);
	});

	it('rejects a closed deterministic slot returned by availability', async () => {
		let closed: { date: string; time: string } | undefined;
		for (const date of ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08']) {
			const time = await findSlot(client, DEALER, date, false);
			if (time) {
				closed = { date, time };
				break;
			}
		}
		expect(closed).toBeDefined();
		const result = await call('book_appointment', {
			...booking,
			appointmentDate: closed?.date,
			appointmentTime: closed?.time,
		});
		expect(result.isError).toBe(true);
	});

	it('hides another customer appointments identically to missing IDs/VINs and denies mutations', async () => {
		const appointment = await book();
		signIn('cust-test-002');
		const args = { dealerId: DEALER };
		const hidden = await call('get_appointments', { ...args, appointmentId: appointment.appointmentId });
		const missing = await call('get_appointments', { ...args, appointmentId: 'APT-MISSING' });
		expect(hidden).toEqual(missing);
		expect(await appointmentsOf(GAS_VIN)).toHaveLength(0);
		for (const name of ['update_appointment', 'cancel_appointment']) {
			const result = await call(name, {
				...args,
				appointmentId: appointment.appointmentId,
				...(name === 'update_appointment' && { updates: { additionalComments: 'forged' } }),
			});
			expect(result.isError).toBe(true);
		}
		await expectUnchanged(appointment);
	});

	it.each([
		{ serviceOperations: [{ opCodeID: 'FOREIGN-SERVICE' }] },
		{ transport: { code: 'FOREIGN' } },
		{ advisor: { advisorId: 'FOREIGN' } },
		{ appointmentDate: '2027-02-30' },
		{ appointmentTime: '08:17' },
	])('rejects invalid updates %j', async (updates) => {
		const appointment = await book();
		const result = await call('update_appointment', {
			dealerId: DEALER,
			appointmentId: appointment.appointmentId,
			updates,
		});
		expect(result.isError).toBe(true);
		await expectUnchanged(appointment);
	});

	it('returns additive kilometer recommendations without relabeling miles', async () => {
		const result = await call('get_service_operations', {
			dealerId: DEALER,
			vin: GAS_VIN,
			mileage: 15000,
			mileageUnit: 'km',
		});
		expect(result.isError).toBeFalsy();
		const output = result.structuredContent as {
			servicesAtClosestIntervals: { intervalMileage: number; intervalKilometers: number }[];
		};
		expect(output.servicesAtClosestIntervals[0]?.intervalKilometers).toBe(10000);
		expect(output.servicesAtClosestIntervals[0]?.intervalMileage).toBeCloseTo(10000 / 1.609344);
	});

	it('protects service/options/slots/vehicle reads against foreign VIN and dealers', async () => {
		for (const [name, args] of [
			['get_service_operations', { dealerId: DEALER, vin: 'TESTVIN0000009999' }],
			['get_service_operations', { dealerId: DEALER, vin: EV_VIN }],
			['get_booking_options', { dealerId: DEALER, vin: GAS_VIN, opCodeIDs: ['FOREIGN'] }],
			['get_available_time_slots', { dealerId: 'OTHER', startDate: '2027-01-04', endDate: '2027-01-04' }],
			['get_vehicle_details', { vehicleKey: 'TESTVIN0000009999' }],
			['get_vehicle_details', { vehicleKey: EV_VIN }],
		] as const) {
			expect((await call(name, args)).isError, `${name} ${JSON.stringify(args)}`).toBe(true);
		}
	});

	it('rejects update/cancel after appointment wall time in the saved timezone', async () => {
		const appointment = await getSchedulingStore().create(
			{ ...booking, appointmentDate: '2027-01-01', appointmentTime: '08:00' },
			'America/Sao_Paulo',
		);
		for (const name of ['update_appointment', 'cancel_appointment']) {
			const result = await call(name, {
				dealerId: DEALER,
				appointmentId: appointment.appointmentId,
				...(name === 'update_appointment' && { updates: { additionalComments: 'late' } }),
			});
			expect(result.isError).toBe(true);
		}
	});
});
