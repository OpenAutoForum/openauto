import { AppointmentSchema } from '@openautoforum/standards/scheduling';
import type { BookAppointmentInput } from '@openautoforum/standards/scheduling/operations';
import type { SchedulingStore } from '@openautoforum/brand-pack';
import { beforeEach, describe, expect, it } from 'vitest';
import { createInMemorySchedulingStore } from './appointment-store.js';

const booking: BookAppointmentInput = {
	dealerId: 'DLR01',
	appointmentDate: '2026-06-15',
	appointmentTime: '09:00',
	customer: {
		identifier: 'CUST-TEST-001',
		name: { firstName: 'Jane', lastName: 'Smith' },
	},
	vehicle: { vin: '1VWAA7A3XDC123456' },
	serviceOperations: [{ opCodeID: 'OIL-CHANGE' }],
};

let store: SchedulingStore;

beforeEach(() => {
	store = createInMemorySchedulingStore();
});

describe('store lifecycle', () => {
	it('starts empty before any create', async () => {
		expect(await store.listByDealerId('DLR01')).toHaveLength(0);
	});

	it('stores backend timezone and preserves timezone/customer during update and cancellation', async () => {
		const appointment = await store.create(booking, 'America/Sao_Paulo');
		const updated = await store.update(appointment.appointmentId, {
			appointmentTime: '10:00',
			appointmentTimezone: 'UTC',
			customer: { identifier: 'forged' },
		} as Parameters<SchedulingStore['update']>[1]);
		expect(updated?.appointmentTimezone).toBe('America/Sao_Paulo');
		expect(updated?.customer).toEqual(appointment.customer);
		expect((await store.cancel(appointment.appointmentId))?.appointmentTimezone).toBe('America/Sao_Paulo');
	});
});

describe('createAppointment', () => {
	it('generates appointmentId matching APT-{8 uppercase alphanumeric}', async () => {
		const apt = await store.create(booking);
		expect(apt.appointmentId).toMatch(/^APT-[A-F0-9]{8}$/);
	});

	it('generates confirmationNumber matching CONF-{8 uppercase alphanumeric}', async () => {
		const apt = await store.create(booking);
		expect(apt.confirmationNumber).toMatch(/^CONF-[A-F0-9]{8}$/);
	});

	it('sets status to SCHEDULED', async () => {
		const apt = await store.create(booking);
		expect(apt.status).toBe('SCHEDULED');
	});

	it('maps BookAppointmentRequest fields correctly', async () => {
		const apt = await store.create(booking);
		expect(apt.dealerId).toBe(booking.dealerId);
		expect(apt.appointmentDate).toBe(booking.appointmentDate);
		expect(apt.appointmentTime).toBe(booking.appointmentTime);
		expect(apt.vin).toBe(booking.vehicle.vin);
		expect(apt.serviceOperations).toEqual(booking.serviceOperations);
		expect(apt.customer?.identifier).toBe(booking.customer.identifier);
		expect(apt.customer?.name).toEqual(booking.customer.name);
	});

	it('output conforms to AppointmentSchema', async () => {
		const apt = await store.create(booking);
		const result = AppointmentSchema.safeParse(apt);
		expect(result.success).toBe(true);
	});

	it('two calls produce different appointmentIds', async () => {
		const a = await store.create(booking);
		const b = await store.create(booking);
		expect(a.appointmentId).not.toBe(b.appointmentId);
	});

	it('two calls produce different confirmationNumbers', async () => {
		const a = await store.create(booking);
		const b = await store.create(booking);
		expect(a.confirmationNumber).not.toBe(b.confirmationNumber);
	});
});

describe('getAppointmentById', () => {
	it('returns the appointment after creation', async () => {
		const apt = await store.create(booking);
		const found = await store.getById(apt.appointmentId);
		expect(found).toEqual(apt);
	});

	it('returns undefined for unknown id', async () => {
		expect(await store.getById('APT-UNKNOWN1')).toBeUndefined();
	});

	it('returns undefined for cancelled appointment', async () => {
		const apt = await store.create(booking);
		await store.cancel(apt.appointmentId);
		expect(await store.getById(apt.appointmentId)).toBeUndefined();
	});
});

describe('getAppointmentsByVin', () => {
	it('returns all non-cancelled appointments for a vin', async () => {
		await store.create(booking);
		await store.create(booking);
		const results = await store.listByVin(booking.vehicle.vin, booking.dealerId);
		expect(results).toHaveLength(2);
	});

	it('excludes cancelled appointments', async () => {
		const apt = await store.create(booking);
		await store.create(booking);
		await store.cancel(apt.appointmentId);
		const results = await store.listByVin(booking.vehicle.vin, booking.dealerId);
		expect(results).toHaveLength(1);
	});

	it('filters out appointments before startDate', async () => {
		await store.create({ ...booking, appointmentDate: '2026-06-10' });
		await store.create({ ...booking, appointmentDate: '2026-06-20' });
		const results = await store.listByVin(booking.vehicle.vin, booking.dealerId, '2026-06-15');
		expect(results).toHaveLength(1);
		expect(results[0]?.appointmentDate).toBe('2026-06-20');
	});

	it('filters out appointments after endDate', async () => {
		await store.create({ ...booking, appointmentDate: '2026-06-10' });
		await store.create({ ...booking, appointmentDate: '2026-06-20' });
		const results = await store.listByVin(booking.vehicle.vin, booking.dealerId, undefined, '2026-06-15');
		expect(results).toHaveLength(1);
		expect(results[0]?.appointmentDate).toBe('2026-06-10');
	});

	it('includes appointment exactly on startDate', async () => {
		await store.create({ ...booking, appointmentDate: '2026-06-15' });
		await store.create({ ...booking, appointmentDate: '2026-06-20' });
		const results = await store.listByVin(booking.vehicle.vin, booking.dealerId, '2026-06-15');
		expect(results).toHaveLength(2);
		expect(results.map((a) => a.appointmentDate)).toContain('2026-06-15');
	});

	it('includes appointment exactly on endDate', async () => {
		await store.create({ ...booking, appointmentDate: '2026-06-10' });
		await store.create({ ...booking, appointmentDate: '2026-06-15' });
		const results = await store.listByVin(booking.vehicle.vin, booking.dealerId, undefined, '2026-06-15');
		expect(results).toHaveLength(2);
		expect(results.map((a) => a.appointmentDate)).toContain('2026-06-15');
	});

	it('returns empty array when vin has no appointments', async () => {
		expect(await store.listByVin('NO-VIN-MATCH', booking.dealerId)).toHaveLength(0);
	});

	it('excludes appointments from a different dealerId even when vin matches', async () => {
		await store.create({ ...booking, dealerId: 'OTHER-DLR' });
		const results = await store.listByVin(booking.vehicle.vin, booking.dealerId);
		expect(results).toHaveLength(0);
	});
});

describe('getAppointmentsByDealerId', () => {
	it('returns all non-cancelled appointments for a dealerId', async () => {
		await store.create(booking);
		await store.create(booking);
		expect(await store.listByDealerId('DLR01')).toHaveLength(2);
	});

	it('excludes cancelled appointments', async () => {
		const apt = await store.create(booking);
		await store.create(booking);
		await store.cancel(apt.appointmentId);
		expect(await store.listByDealerId('DLR01')).toHaveLength(1);
	});

	it('returns empty array when dealerId has no appointments', async () => {
		expect(await store.listByDealerId('DLR-NONE')).toHaveLength(0);
	});
});

describe('updateAppointment', () => {
	it('merges updated fields into existing appointment', async () => {
		const apt = await store.create(booking);
		const updated = await store.update(apt.appointmentId, {
			appointmentTime: '10:30',
		});
		expect(updated?.appointmentTime).toBe('10:30');
	});

	it('returns undefined for unknown id', async () => {
		expect(
			await store.update('APT-UNKNOWN1', {
				appointmentTime: '10:00',
			}),
		).toBeUndefined();
	});

	it('returns undefined for cancelled appointment', async () => {
		const apt = await store.create(booking);
		await store.cancel(apt.appointmentId);
		expect(
			await store.update(apt.appointmentId, {
				appointmentTime: '10:00',
			}),
		).toBeUndefined();
	});

	it('preserves immutable fields after update', async () => {
		const apt = await store.create(booking);
		const updated = await store.update(apt.appointmentId, {
			appointmentTime: '11:00',
		});
		expect(updated?.appointmentId).toBe(apt.appointmentId);
		expect(updated?.vin).toBe(apt.vin);
		expect(updated?.dealerId).toBe(apt.dealerId);
		expect(updated?.status).toBe(apt.status);
		expect(updated?.confirmationNumber).toBe(apt.confirmationNumber);
	});
});

describe('cancelAppointment', () => {
	it('returns the appointment with status CANCELLED', async () => {
		const apt = await store.create(booking);
		const cancelled = await store.cancel(apt.appointmentId);
		expect(cancelled?.status).toBe('CANCELLED');
	});

	it('subsequent getAppointmentById returns undefined', async () => {
		const apt = await store.create(booking);
		await store.cancel(apt.appointmentId);
		expect(await store.getById(apt.appointmentId)).toBeUndefined();
	});

	it('returns undefined for unknown id', async () => {
		expect(await store.cancel('APT-UNKNOWN1')).toBeUndefined();
	});

	it('is idempotent — cancelling already-cancelled returns the cancelled appointment', async () => {
		const apt = await store.create(booking);
		await store.cancel(apt.appointmentId);
		const second = await store.cancel(apt.appointmentId);
		expect(second?.status).toBe('CANCELLED');
	});
});

describe('instance isolation', () => {
	it('does not share state between stores', async () => {
		const other = createInMemorySchedulingStore();
		const apt = await store.create(booking);
		expect(await other.getById(apt.appointmentId)).toBeUndefined();
		expect(await other.listByDealerId(booking.dealerId)).toHaveLength(0);
	});
});
