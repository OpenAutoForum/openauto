import type { IntlShape } from 'react-intl';
import {
	addCalendarDays,
	dateInTimezone,
	getMarket,
	getSchedulerFormatterOptions,
	isAppointmentFuture,
	metricUnit,
	metricValue,
} from '../shared/utils/formatters.js';
import {
	type BookingMetric,
	type Dealer,
	type HelpContext,
	STEP_CONFIG,
	type TimeSlot,
	type TransportOption,
} from './types.js';

export function translatedStepConfig(intl: IntlShape) {
	return Object.fromEntries(
		Object.entries(STEP_CONFIG).map(([id, config]) => [
			id,
			{
				...config,
				label: intl.formatMessage({ id: config.label }),
			},
		]),
	) as typeof STEP_CONFIG;
}

export function bookingTimezone(dealer?: Pick<Dealer, 'timezone'> | null): string {
	return dealer?.timezone ?? getMarket().timezone;
}

export function bookingDateRange(timezone: string, now = new Date()) {
	const startDate = dateInTimezone(now, timezone);
	return { startDate, endDate: addCalendarDays(startDate, 14) };
}

export function recommendationMileage(odometer?: BookingMetric) {
	if (odometer === undefined) return {};
	return {
		mileage: metricValue(odometer),
		mileageUnit: metricUnit(odometer, getMarket().distanceUnit),
	};
}

export function bookingOdometer(odometer?: BookingMetric) {
	if (odometer === undefined) return undefined;
	return typeof odometer === 'number' ? { value: odometer, uom: getMarket().distanceUnit } : odometer;
}

export function formatBookingMetric(value: BookingMetric, locale: string): string {
	const unit = metricUnit(value, getMarket().distanceUnit);
	return new Intl.NumberFormat(locale, {
		style: 'unit',
		unit: unit === 'km' ? 'kilometer' : 'mile',
		unitDisplay: 'short',
		maximumFractionDigits: 1,
	}).format(metricValue(value) ?? 0);
}

// Calendar dates and clock times are wall values, not browser-local instants.
export function formatBookingDate(date: string, locale: string, long = false): string {
	return new Intl.DateTimeFormat(locale, {
		timeZone: 'UTC',
		weekday: long ? 'long' : 'short',
		month: long ? 'long' : 'short',
		day: 'numeric',
		year: 'numeric',
	}).format(new Date(`${date.split('T')[0]}T12:00:00Z`));
}

export function formatBookingTime(time: string, locale: string): string {
	return new Intl.DateTimeFormat(locale, {
		timeZone: 'UTC',
		hour: 'numeric',
		minute: '2-digit',
	}).format(new Date(`2000-01-01T${time.slice(0, 5)}:00Z`));
}

export function formatBookingPrice(value: number | undefined, locale: string, currency?: string): string | undefined {
	if (value === undefined) return undefined;
	const options = getSchedulerFormatterOptions(locale);
	return new Intl.NumberFormat(options.locale, {
		style: 'currency',
		currency: currency ?? options.currencyCode,
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	}).format(value);
}

export function flattenTimeslots(
	days: Array<{
		date: string;
		isOpen: boolean;
		timeslots: Array<{ time: string; isAvailable: boolean }>;
	}>,
	timezone: string,
	now = new Date(),
): TimeSlot[] {
	return days
		.filter((day) => day.isOpen)
		.flatMap((day) =>
			day.timeslots.map((slot) => ({
				date: day.date,
				time: slot.time,
				isAvailable: slot.isAvailable && isAppointmentFuture(day.date, slot.time, timezone, now),
			})),
		);
}

export function mapTransportOptions(
	raw: Array<{
		code: string;
		name: string;
		comments?: string;
		isValet?: boolean;
		isLoanerAvailable?: boolean;
		estimatedCost?: number;
		currency?: string;
		enabled?: boolean;
	}>,
): TransportOption[] {
	return raw.map((o) => ({
		code: o.code,
		name: o.name,
		description: o.comments ?? '',
		isValet: o.isValet ?? false,
		isLoanerAvailable: o.isLoanerAvailable ?? false,
		estimatedCost: o.estimatedCost ?? 0,
		currency: o.currency ?? getMarket().currency,
		isAvailable: o.enabled ?? true,
	}));
}

export function buildCompletionMessage(intl: IntlShape, confirmation: string): string {
	return `[BOOKING COMPLETE] ${intl.formatMessage({ id: 'booking.event.complete' }, { confirmation })}\n${intl.formatMessage({ id: 'booking.event.locale' }, { locale: intl.locale })}`;
}

export function buildHelpPrompt(intl: IntlShape, question: string, context: HelpContext): string {
	return `[BOOKING WIZARD HELP REQUEST]\n${intl.formatMessage(
		{ id: 'booking.help.prompt' },
		{
			step: intl.formatMessage({ id: STEP_CONFIG[context.currentStep].label }),
			question,
			selections: JSON.stringify(context.selections, null, 2),
			options: JSON.stringify(context.visibleOptions, null, 2),
		},
	)}\n${intl.formatMessage({ id: 'booking.event.locale' }, { locale: intl.locale })}`;
}
