import { AppointmentTimeSlotsSchema } from '@openautoforum/standards/scheduling';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateTimeSlots, isFutureAppointment } from './time-slot-generator.js';

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

const DEALER_ID = 'DLR01';
const MONDAY = '2026-06-15';
const SATURDAY = '2026-06-20';
const SUNDAY = '2026-06-21';

describe('generateTimeSlots — day patterns', () => {
	it('Sunday: isOpen false, timeslots empty', () => {
		const result = generateTimeSlots(DEALER_ID, SUNDAY, SUNDAY);
		const day = result.availableTimeslots.days[0];
		expect(day?.isOpen).toBe(false);
		expect(day?.timeslots).toHaveLength(0);
	});

	it('Saturday: isOpen true, hoursOfOperation 09:00–13:00', () => {
		const result = generateTimeSlots(DEALER_ID, SATURDAY, SATURDAY);
		const day = result.availableTimeslots.days[0];
		expect(day?.isOpen).toBe(true);
		expect(day?.hoursOfOperation?.availabilityStartTime).toBe('09:00');
		expect(day?.hoursOfOperation?.availabilityEndTime).toBe('13:00');
	});

	it('Saturday: 8 slots (09:00 through 12:30)', () => {
		const result = generateTimeSlots(DEALER_ID, SATURDAY, SATURDAY);
		const day = result.availableTimeslots.days[0];
		expect(day?.timeslots).toHaveLength(8);
	});

	it('Saturday: first slot 09:00, last slot 12:30', () => {
		const result = generateTimeSlots(DEALER_ID, SATURDAY, SATURDAY);
		const slots = result.availableTimeslots.days[0]?.timeslots ?? [];
		expect(slots[0]?.time).toBe('09:00');
		expect(slots[slots.length - 1]?.time).toBe('12:30');
	});

	it('Weekday: isOpen true, hoursOfOperation 08:00–17:00', () => {
		const result = generateTimeSlots(DEALER_ID, MONDAY, MONDAY);
		const day = result.availableTimeslots.days[0];
		expect(day?.isOpen).toBe(true);
		expect(day?.hoursOfOperation?.availabilityStartTime).toBe('08:00');
		expect(day?.hoursOfOperation?.availabilityEndTime).toBe('17:00');
	});

	it('Weekday: 18 slots (08:00 through 16:30)', () => {
		const result = generateTimeSlots(DEALER_ID, MONDAY, MONDAY);
		const day = result.availableTimeslots.days[0];
		expect(day?.timeslots).toHaveLength(18);
	});

	it('Weekday: first slot 08:00, last slot 16:30', () => {
		const result = generateTimeSlots(DEALER_ID, MONDAY, MONDAY);
		const slots = result.availableTimeslots.days[0]?.timeslots ?? [];
		expect(slots[0]?.time).toBe('08:00');
		expect(slots[slots.length - 1]?.time).toBe('16:30');
	});

	it('all slots follow HH:MM format', () => {
		const result = generateTimeSlots(DEALER_ID, MONDAY, MONDAY);
		const slots = result.availableTimeslots.days[0]?.timeslots ?? [];
		for (const slot of slots) {
			expect(slot.time).toMatch(/^\d{2}:\d{2}$/);
		}
	});
});

describe('generateTimeSlots — determinism', () => {
	it('same inputs produce identical results on two calls', () => {
		const a = generateTimeSlots(DEALER_ID, MONDAY, MONDAY);
		const b = generateTimeSlots(DEALER_ID, MONDAY, MONDAY);
		expect(a).toEqual(b);
	});

	it('different dealerId produces different slot availability across the same week', () => {
		// Compare across Mon–Sat (98 slots) to eliminate single-day hash collision
		const a = generateTimeSlots('DLR01', MONDAY, SATURDAY);
		const b = generateTimeSlots('DLR99', MONDAY, SATURDAY);
		const aOpenness = a.availableTimeslots.days.flatMap((d) => d.timeslots ?? []).map((s) => s.isOpen);
		const bOpenness = b.availableTimeslots.days.flatMap((d) => d.timeslots ?? []).map((s) => s.isOpen);
		expect(aOpenness).not.toEqual(bOpenness);
	});
});

describe('generateTimeSlots — unavailability ratio', () => {
	it('~20% of slots are unavailable across a full work week (ratio 0.10–0.30)', () => {
		// Mon 2026-06-15 through Sat 2026-06-20 (skip Sunday 2026-06-21)
		const result = generateTimeSlots(DEALER_ID, MONDAY, SATURDAY);
		const allSlots = result.availableTimeslots.days.flatMap((d) => d.timeslots ?? []);
		const unavailable = allSlots.filter((s) => !s.isOpen).length;
		const ratio = unavailable / allSlots.length;
		expect(ratio).toBeGreaterThanOrEqual(0.1);
		expect(ratio).toBeLessThanOrEqual(0.3);
	});
});

describe('generateTimeSlots — schema conformance', () => {
	it('output conforms to AppointmentTimeSlotsSchema', () => {
		const result = generateTimeSlots(DEALER_ID, MONDAY, SATURDAY);
		const parsed = AppointmentTimeSlotsSchema.safeParse(result);
		expect(parsed.success).toBe(true);
	});
});

describe('generateTimeSlots — isToday', () => {
	it('isToday is true only for the reference date', () => {
		const ref = new Date('2026-06-15T14:00:00');
		const result = generateTimeSlots(DEALER_ID, MONDAY, SATURDAY, ref);
		const days = result.availableTimeslots.days;
		const todayDay = days.find((d) => d.calendarDate === MONDAY);
		const otherDay = days.find((d) => d.calendarDate === SATURDAY);
		expect(todayDay?.isToday).toBe(true);
		expect(otherDay?.isToday).toBe(false);
	});
});

describe('generateTimeSlots — date range', () => {
	it('returns exactly N days for an N-day range', () => {
		// 2026-06-15 to 2026-06-21 = 7 days
		const result = generateTimeSlots(DEALER_ID, MONDAY, SUNDAY);
		expect(result.availableTimeslots.days).toHaveLength(7);
	});

	it('rejects reversed and impossible calendar ranges', () => {
		expect(() => generateTimeSlots(DEALER_ID, '2026-06-21', '2026-06-15')).toThrow();
		expect(() => generateTimeSlots(DEALER_ID, '2026-02-30', '2026-03-01')).toThrow();
	});

	it('uses dealer timezone at the UTC/Brazil date boundary and rejects elapsed slots', () => {
		const now = new Date('2026-06-16T01:00:00Z');
		const result = generateTimeSlots(DEALER_ID, MONDAY, MONDAY, now, {
			timezone: 'America/Sao_Paulo',
		});
		expect(result.availableTimeslots.days[0]?.isToday).toBe(true);
		expect(result.availableTimeslots.days[0]?.timeslots?.every((slot) => !slot.isOpen)).toBe(true);
		expect(isFutureAppointment(MONDAY, '23:00', 'America/Sao_Paulo', now)).toBe(true);
		expect(isFutureAppointment(MONDAY, '21:00', 'America/Sao_Paulo', now)).toBe(false);
	});

	it('single-day range returns exactly 1 day', () => {
		const result = generateTimeSlots(DEALER_ID, MONDAY, MONDAY);
		expect(result.availableTimeslots.days).toHaveLength(1);
	});

	it('each day carries the correct calendarDate', () => {
		const result = generateTimeSlots(DEALER_ID, MONDAY, MONDAY);
		expect(result.availableTimeslots.days[0]?.calendarDate).toBe(MONDAY);
	});
});
