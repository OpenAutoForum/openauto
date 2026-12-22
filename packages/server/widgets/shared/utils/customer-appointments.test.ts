import type { App } from '@modelcontextprotocol/ext-apps';
import type { Appointment } from '@openautoforum/standards/scheduling';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCustomerAppointments } from './customer-appointments.js';

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date('2026-11-03T14:00:00Z'));
});
afterEach(() => vi.useRealTimers());

const dealers = [
	{ id: 'A', name: 'Primeira', timezone: 'America/Sao_Paulo' },
	{ id: 'B', name: 'Segunda', timezone: 'America/Sao_Paulo' },
];
const appointment = (id: string, dealerId: string, vin = 'VIN1'): Appointment => ({
	appointmentId: id,
	dealerId,
	vin,
	status: 'SCHEDULED',
	appointmentDate: '2026-11-04',
	appointmentTime: '08:00',
});

describe('customer appointment list', () => {
	it('merges dealer-scoped reads, names and timezones; excludes elapsed/cancelled and mismatched records', async () => {
		const first = appointment('FIRST', 'A');
		const second = {
			...appointment('SECOND', 'B', 'VIN2'),
			appointmentTime: '09:00',
		};
		const callServerTool = vi.fn(async ({ arguments: args }) => ({
			content: [],
			structuredContent: {
				appointments:
					args?.dealerId === 'A' && args.vin === 'VIN1'
						? [
								first,
								first,
								{
									...first,
									appointmentId: 'PAST',
									appointmentDate: '2026-11-03',
									appointmentTime: '10:00',
								},
								{ ...first, appointmentId: 'CANCELLED', status: 'CANCELLED' },
								appointment('WRONG-DEALER', 'B'),
								appointment('WRONG-VIN', 'A', 'OTHER'),
							]
						: args?.dealerId === 'B' && args.vin === 'VIN2'
							? [second]
							: [],
			},
		})) as App['callServerTool'];
		const result = await loadCustomerAppointments({ callServerTool }, ['VIN1', 'VIN2', 'VIN1'], dealers);
		expect(callServerTool).toHaveBeenCalledTimes(4);
		expect(result.map((row) => row.appointmentId)).toEqual(['FIRST', 'SECOND']);
		expect(result[1]).toMatchObject({
			dealerId: 'B',
			vin: 'VIN2',
			dealerName: 'Segunda',
			appointmentTimezone: 'America/Sao_Paulo',
		});
	});

	it('rejects partial lists when any provider read fails, allowing a fresh retry', async () => {
		let fail = true;
		const callServerTool = vi.fn(async ({ arguments: args }) =>
			args?.dealerId === 'B' && fail
				? { content: [], isError: true }
				: {
						content: [],
						structuredContent: {
							appointments: [appointment(String(args?.dealerId), String(args?.dealerId))],
						},
					},
		) as App['callServerTool'];
		await expect(loadCustomerAppointments({ callServerTool }, ['VIN1'], dealers)).rejects.toThrow(
			'Invalid appointment response',
		);
		fail = false;
		expect(await loadCustomerAppointments({ callServerTool }, ['VIN1'], dealers)).toHaveLength(2);
	});

	it('returns an empty list without requests when there are no vehicles', async () => {
		const callServerTool = vi.fn() as App['callServerTool'];
		expect(await loadCustomerAppointments({ callServerTool }, [], dealers)).toEqual([]);
		expect(callServerTool).not.toHaveBeenCalled();
	});
});
