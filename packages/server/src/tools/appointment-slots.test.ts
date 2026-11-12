import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import type { BookAppointmentInput } from '@openauto/standards/scheduling/operations';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getSchedulingStore, resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { text } from '../test-support/tool-helpers.js';

const DEALER = 'TD001';
const VIN = 'TESTVIN0000000001';

const booking: BookAppointmentInput = {
	dealerId: DEALER,
	appointmentDate: '2026-06-15',
	appointmentTime: '09:00',
	customer: { identifier: 'cust-test-001', name: { firstName: 'Taylor', lastName: 'Morgan' } },
	vehicle: { vin: VIN },
	serviceOperations: [{ opCodeID: 'SVC-001' }],
};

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

describe('auth challenge', () => {
	it.each([
		['get_available_time_slots', { dealerId: DEALER, startDate: '2026-01-05', endDate: '2026-01-05' }],
		['get_appointments', { dealerId: DEALER, vin: VIN }],
	])('%s returns isError and auth challenge message without a valid token', async (name, args) => {
		const result = await client.callTool({ name, arguments: args });
		expect(result.isError).toBe(true);
		expect(text(result).toLowerCase()).toContain('authentication required');
	});
});

describe('get_available_time_slots', () => {
	// Mon 2026-01-05 -> Sun 2026-01-11: a full week with every day type.
	const args = { dealerId: DEALER, startDate: '2026-01-05', endDate: '2026-01-11' };

	type Day = { calendarDate: string; isOpen: boolean; timeslots: { time: string; isOpen: boolean }[] };
	const days = (result: Awaited<ReturnType<Client['callTool']>>) =>
		(result.structuredContent as { availableTimeslots: { days: Day[] } }).availableTimeslots.days;

	beforeEach(() => signIn('cust-test-001'));

	it('text content is "Time slots loaded" and the structured content names the dealer', async () => {
		const result = await client.callTool({ name: 'get_available_time_slots', arguments: args });
		expect(text(result)).toBe('Time slots loaded');
		expect((result.structuredContent as { dealerId: string }).dealerId).toBe(DEALER);
	});

	it('uses the pack dealer service hours: weekday 08:00-16:30, Saturday 09:00-12:30, Sunday closed', async () => {
		const result = await days(await client.callTool({ name: 'get_available_time_slots', arguments: args }));
		const monday = result.find((d) => d.calendarDate === '2026-01-05');
		expect(monday?.isOpen).toBe(true);
		expect(monday?.timeslots[0]?.time).toBe('08:00');
		expect(monday?.timeslots.at(-1)?.time).toBe('16:30');
		const saturday = result.find((d) => d.calendarDate === '2026-01-10');
		expect(saturday?.timeslots[0]?.time).toBe('09:00');
		expect(saturday?.timeslots.at(-1)?.time).toBe('12:30');
		const sunday = result.find((d) => d.calendarDate === '2026-01-11');
		expect(sunday?.isOpen).toBe(false);
		expect(sunday?.timeslots).toHaveLength(0);
	});

	it('results are deterministic: same inputs produce identical slots', async () => {
		const first = await client.callTool({ name: 'get_available_time_slots', arguments: args });
		const second = await client.callTool({ name: 'get_available_time_slots', arguments: args });
		expect(first.structuredContent).toEqual(second.structuredContent);
	});

	it('returns an error when required dealerId is omitted', async () => {
		const result = await client.callTool({
			name: 'get_available_time_slots',
			arguments: { startDate: args.startDate, endDate: args.endDate },
		});
		expect(result.isError).toBe(true);
	});
});

describe('get_appointments', () => {
	type Appointments = { appointments: { appointmentId: string; appointmentDate: string }[] };
	const get = async (args: Record<string, unknown>) =>
		client.callTool({ name: 'get_appointments', arguments: { dealerId: DEALER, ...args } });
	const seed = (overrides: Partial<BookAppointmentInput> = {}) =>
		getSchedulingStore().create({ ...booking, ...overrides });

	beforeEach(() => signIn('cust-test-001'));

	it('returns an empty list when the vin has no appointments', async () => {
		const result = await get({ vin: VIN });
		expect((result.structuredContent as Appointments).appointments).toHaveLength(0);
		expect(text(result)).toBe('You have 0 upcoming appointment(s).');
	});

	it('by appointmentId returns the specific appointment after seeding', async () => {
		const apt = await seed();
		const result = await get({ appointmentId: apt.appointmentId });
		const { appointments } = result.structuredContent as Appointments;
		expect(appointments).toHaveLength(1);
		expect(appointments[0]?.appointmentId).toBe(apt.appointmentId);
	});

	it('by unknown appointmentId returns an empty list', async () => {
		const result = await get({ appointmentId: 'APT-NOTFOUND' });
		expect((result.structuredContent as Appointments).appointments).toHaveLength(0);
	});

	it('by vin returns all matching appointments and the text reflects the count', async () => {
		await seed();
		await seed();
		const result = await get({ vin: VIN });
		expect((result.structuredContent as Appointments).appointments).toHaveLength(2);
		expect(text(result)).toBe('You have 2 upcoming appointment(s).');
	});

	it('by vin + startDate / endDate filters appointments outside the range', async () => {
		await seed({ appointmentDate: '2026-06-10' });
		await seed({ appointmentDate: '2026-06-20' });
		const after = await get({ vin: VIN, startDate: '2026-06-15' });
		expect((after.structuredContent as Appointments).appointments.map((a) => a.appointmentDate)).toEqual([
			'2026-06-20',
		]);
		const before = await get({ vin: VIN, endDate: '2026-06-15' });
		expect((before.structuredContent as Appointments).appointments.map((a) => a.appointmentDate)).toEqual([
			'2026-06-10',
		]);
	});

	it('returns nothing for appointments at a different dealer, by vin or by id', async () => {
		const apt = await seed({ dealerId: 'TD002' });
		expect(((await get({ vin: VIN })).structuredContent as Appointments).appointments).toHaveLength(0);
		expect(
			((await get({ appointmentId: apt.appointmentId })).structuredContent as Appointments).appointments,
		).toHaveLength(0);
	});

	it('returns nothing for a vin the customer does not own', async () => {
		await seed({ vehicle: { vin: 'TESTVIN0000000002' } });
		const result = await get({ vin: 'TESTVIN0000000002' });
		expect((result.structuredContent as Appointments).appointments).toHaveLength(0);
	});

	it('returns an error when neither appointmentId nor vin is provided', async () => {
		await seed();
		expect((await get({})).isError).toBe(true);
	});
});
