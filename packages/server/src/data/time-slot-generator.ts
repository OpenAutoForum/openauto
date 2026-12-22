import type { Dealer } from '@openautoforum/brand-pack';
import { type AppointmentTimeSlots, type DayOfWeek, DayOfWeekTypeSchema } from '@openautoforum/standards/scheduling';

type DealerServiceHours = NonNullable<Dealer['serviceHours']>;

export interface ScheduleContext {
	timezone?: string;
	serviceHours?: DealerServiceHours;
}

export function isValidCalendarDate(value: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const date = new Date(`${value}T00:00:00Z`);
	return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Calendar comparison never interprets dealer wall time in the process/browser timezone. */
export function localDateTime(now: Date, timezone: string): string {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone: timezone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hourCycle: 'h23',
	}).formatToParts(now);
	const part = (name: string) => parts.find((p) => p.type === name)?.value;
	return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}:${part('second')}`;
}

export function isFutureAppointment(date: string, time: string, timezone: string, now: Date = new Date()): boolean {
	return (
		isValidCalendarDate(date) &&
		/^([01]\d|2[0-3]):[0-5]\d$/.test(time) &&
		`${date}T${time}:00` > localDateTime(now, timezone)
	);
}

function hashCode(str: string): number {
	let hash = 0;
	for (let i = 0; i < str.length; i++) hash = (hash << 5) - hash + str.charCodeAt(i);
	return Math.abs(hash);
}

export function generateTimeSlots(
	dealerId: string,
	startDate: string,
	endDate: string,
	referenceDate: Date = new Date(),
	context: ScheduleContext = {},
): AppointmentTimeSlots {
	if (!isValidCalendarDate(startDate) || !isValidCalendarDate(endDate) || startDate > endDate) {
		throw new Error('Invalid calendar range');
	}
	const current = new Date(`${startDate}T00:00:00Z`);
	const end = new Date(`${endDate}T00:00:00Z`);
	if ((end.getTime() - current.getTime()) / 86400000 > 366) throw new Error('Calendar range too large');
	const timezone = context.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
	const today = localDateTime(referenceDate, timezone).slice(0, 10);
	const days: DayOfWeek[] = [];
	while (current <= end) {
		const date = current.toISOString().slice(0, 10);
		const dayName = DayOfWeekTypeSchema.parse(
			current.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }),
		);
		const index = current.getUTCDay();
		const key = dayName.toLowerCase() as keyof DealerServiceHours;
		const hours = context.serviceHours
			? context.serviceHours[key]
			: index === 0
				? null
				: index === 6
					? { open: '09:00', close: '13:00' }
					: { open: '08:00', close: '17:00' };
		const timeslots: { time: string; isOpen: boolean }[] = [];
		if (hours) {
			const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
			for (let minute = minutes(hours.open); minute < minutes(hours.close); minute += 30) {
				const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
				timeslots.push({
					time,
					isOpen:
						hashCode(`${dealerId}-${date}-${time}`) % 5 !== 0 &&
						isFutureAppointment(date, time, timezone, referenceDate),
				});
			}
		}
		days.push({
			calendarDate: date,
			dayOfWeek: dayName,
			isToday: date === today,
			isOpen: hours !== null,
			...(hours && {
				hoursOfOperation: {
					availabilityStartTime: hours.open,
					availabilityEndTime: hours.close,
				},
			}),
			timeslots,
		});
		current.setUTCDate(current.getUTCDate() + 1);
	}
	return { availableTimeslots: { days } };
}
