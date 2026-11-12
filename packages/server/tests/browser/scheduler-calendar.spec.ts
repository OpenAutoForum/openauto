import { expect, test } from '@playwright/test';
import { generateTimeSlots, isFutureAppointment, localDateTime } from '../../src/data/time-slot-generator.js';

// Exercise the real backend calendar alongside browser flows. The browser endpoint fixtures
// intentionally expose an elapsed slot to ensure the client also checks dealer wall time.
test('backend São Paulo calendar has precise UTC boundary and inclusive range bounds', () => {
	const timezone = 'America/Sao_Paulo';
	const now = new Date('2026-10-28T01:00:00Z');
	expect(localDateTime(now, timezone)).toBe('2026-10-27T22:00:00');
	expect(isFutureAppointment('2026-10-27', '21:59', timezone, now)).toBe(false);
	expect(isFutureAppointment('2026-10-27', '22:00', timezone, now)).toBe(false);
	expect(isFutureAppointment('2026-10-27', '22:01', timezone, now)).toBe(true);
	expect(isFutureAppointment('2026-10-28', '00:00', timezone, now)).toBe(true);
	const result = generateTimeSlots('TM1', '2026-10-27', '2026-10-28', now, {
		timezone,
	});
	const days = result.availableTimeslots.days;
	expect(days.map((day) => day.calendarDate)).toEqual(['2026-10-27', '2026-10-28']);
	expect(days.map((day) => day.isToday)).toEqual([true, false]);
	expect(days[0].timeslots?.every((slot) => slot.isOpen === false)).toBe(true);
	expect(days[1].timeslots?.map((slot) => slot.time)).toEqual([
		'08:00',
		'08:30',
		'09:00',
		'09:30',
		'10:00',
		'10:30',
		'11:00',
		'11:30',
		'12:00',
		'12:30',
		'13:00',
		'13:30',
		'14:00',
		'14:30',
		'15:00',
		'15:30',
		'16:00',
		'16:30',
	]);
	expect(() => generateTimeSlots('TM1', '2026-10-28', '2026-10-27', now, { timezone })).toThrow(
		'Invalid calendar range',
	);
	expect(() => generateTimeSlots('TM1', '2026-02-30', '2026-03-01', now, { timezone })).toThrow(
		'Invalid calendar range',
	);
});
