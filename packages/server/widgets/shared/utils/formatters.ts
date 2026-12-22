import type { MetricValue } from '@openautoforum/standards/shared';
import { getLocaleConfig, type LocaleConfig } from '../../../src/lib/locale-shared.js';

export type { LocaleConfig };
export { getLocaleConfig };
export interface Market {
	country: string;
	currency: string;
	distanceUnit: 'mi' | 'km';
	odometerUnit: 'mi' | 'km';
	timezone: string;
}
export interface FormatterOptions {
	locale: string;
	currencyCode: string;
	distanceUnit: 'mi' | 'km';
}
export const DEFAULT_FORMATTER_OPTIONS: FormatterOptions = {
	locale: 'en-US',
	currencyCode: 'USD',
	distanceUnit: 'mi',
};
const LEGACY_MARKET: Market = {
	country: 'US',
	currency: 'USD',
	distanceUnit: 'mi',
	odometerUnit: 'mi',
	timezone: 'America/New_York',
};
export function getMarket(): Market {
	const config =
		typeof window === 'undefined'
			? undefined
			: (
					window as unknown as {
						__OPEN_AUTO_CONFIG__?: { market?: Partial<Market> };
					}
				).__OPEN_AUTO_CONFIG__;
	return { ...LEGACY_MARKET, ...config?.market };
}
export function getSchedulerFormatterOptions(locale: string): FormatterOptions {
	const market = getMarket();
	return {
		locale,
		currencyCode: market.currency,
		distanceUnit: market.distanceUnit,
	};
}
export function metricValue(value: number | MetricValue | undefined): number | undefined {
	return typeof value === 'number' ? value : value?.value;
}
export function metricUnit(value: number | MetricValue | undefined, fallback: 'mi' | 'km' = 'mi'): 'mi' | 'km' {
	return typeof value === 'object' && (value.uom === 'km' || value.uom === 'mi') ? value.uom : fallback;
}
function distanceValue(value: number | MetricValue, target: 'mi' | 'km'): number {
	const source = metricUnit(value);
	const amount = metricValue(value) ?? 0;
	return source === target ? amount : source === 'mi' ? amount * 1.60934 : amount / 1.60934;
}
function titleCase(input: string): string {
	return input
		.replace(/[_-]/g, ' ')
		.replace(/\w\S*/g, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
}
/** A dealership calendar date, never the browser or UTC calendar. */
export function dateInTimezone(now: Date = new Date(), timezone = getMarket().timezone): string {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: timezone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
	}).formatToParts(now);
	const part = (type: string) => parts.find((p) => p.type === type)?.value;
	return `${part('year')}-${part('month')}-${part('day')}`;
}
export function addCalendarDays(date: string, days: number): string {
	const [year, month, day] = date.split('-').map(Number);
	const shifted = new Date(Date.UTC(year, month - 1, day + days));
	return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`;
}
export function isAppointmentFuture(
	date: string,
	time: string,
	timezone = getMarket().timezone,
	now = new Date(),
): boolean {
	const today = dateInTimezone(now, timezone);
	if (date !== today) return date > today;
	const currentTime = new Intl.DateTimeFormat('en-GB', {
		timeZone: timezone,
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hourCycle: 'h23',
	}).format(now);
	return `${time.slice(0, 5)}:00` > currentTime;
}
export function formatDate(
	dateStr: string,
	locale = 'en-US',
	options: Intl.DateTimeFormatOptions = {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		year: 'numeric',
	},
): string {
	const datePart = dateStr.split('T')[0];
	return new Date(`${datePart}T12:00:00Z`).toLocaleDateString(locale, {
		...options,
		timeZone: 'UTC',
	});
}
export function formatDateLong(dateStr: string, locale = 'en-US'): string {
	return formatDate(dateStr, locale, {
		weekday: 'long',
		month: 'long',
		day: 'numeric',
		year: 'numeric',
	});
}
export function formatTime(timeStr: string, locale = 'en-US', _market?: Market): string {
	const [hours, minutes] = timeStr.split(':');
	const date = new Date(Date.UTC(2000, 0, 1, Number(hours), Number(minutes)));
	const { use24Hour } = getLocaleConfig(locale);
	return date.toLocaleTimeString(locale, {
		timeZone: 'UTC',
		hour: 'numeric',
		minute: '2-digit',
		hour12: !use24Hour,
	});
}
export function formatCurrency(value: number | undefined, options: FormatterOptions): string | undefined {
	if (value == null) return undefined;
	return new Intl.NumberFormat(options.locale, {
		style: 'currency',
		currency: options.currencyCode,
		maximumFractionDigits: 0,
	}).format(value);
}
export function formatCurrencyPrecise(value: number | undefined, options: FormatterOptions): string | undefined {
	if (value == null) return undefined;
	return new Intl.NumberFormat(options.locale, {
		style: 'currency',
		currency: options.currencyCode,
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	}).format(value);
}
export function formatMileage(value: number | MetricValue | undefined, options: FormatterOptions): string | undefined {
	if (value == null) return undefined;
	// Explicit source units stay explicit; legacy numeric callers retain miles→preferred conversion.
	const unit = typeof value === 'object' ? metricUnit(value, options.distanceUnit) : options.distanceUnit;
	return `${new Intl.NumberFormat(options.locale).format(Math.round(distanceValue(value, unit)))} ${unit}`;
}
export function formatDistance(value: number | MetricValue | undefined, options: FormatterOptions): string | undefined {
	if (value == null) return undefined;
	const unit = typeof value === 'object' ? metricUnit(value, options.distanceUnit) : options.distanceUnit;
	const amount = distanceValue(value, unit);
	const formatted = new Intl.NumberFormat(options.locale, {
		maximumFractionDigits: amount < 10 ? 1 : 0,
	}).format(amount);
	// Intl unit formatting handles translated singular/plural miles correctly.
	if (unit === 'mi')
		return new Intl.NumberFormat(options.locale, {
			style: 'unit',
			unit: 'mile',
			unitDisplay: 'long',
			maximumFractionDigits: amount < 10 ? 1 : 0,
		}).format(amount);
	return `${formatted} km`;
}
export function formatDistanceWithUnit(
	value: number | MetricValue | undefined,
	locale = 'en-US',
	market?: Market,
): string {
	const distanceUnit = market?.distanceUnit ?? getLocaleConfig(locale).distanceUnit;
	return (
		formatDistance(value, {
			locale,
			currencyCode: market?.currency ?? 'USD',
			distanceUnit,
		}) ?? ''
	);
}
export function formatAddress(address: { street: string; city: string; state: string; zipCode: string }): string {
	return `${address.street}, ${address.city}, ${address.state} ${address.zipCode}`;
}
export function formatLaborHoursString(hours: number | undefined, locale = 'en-US'): string {
	if (hours === undefined) return '';
	const unit = hours < 1 ? 'minute' : 'hour';
	const value = hours < 1 ? Math.round(hours * 60) : hours;
	return `~${new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: hours < 1 ? 'short' : 'long', maximumFractionDigits: 2 }).format(value)}`;
}
export function getVehicleDisplayName(vehicle: { year: number; make: string; model: string; trim?: string }): string {
	const base = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
	return vehicle.trim ? `${base} ${vehicle.trim}` : base;
}
export function getVehicleDisplayByVin(
	vin: string,
	vehicles: Array<{
		vin: string;
		year: number;
		make: string;
		model: string;
		color?: string;
	}>,
): string {
	const vehicle = vehicles.find((v) => v.vin === vin);
	if (vehicle)
		return [vehicle.year, vehicle.make, vehicle.model, ...(vehicle.color ? [`(${vehicle.color})`] : [])].join(' ');
	return `VIN: ...${vin.slice(-6)}`;
}
export function formatNumber(value: number, locale = 'en-US'): string {
	return new Intl.NumberFormat(locale).format(value);
}
export function formatLabelFromIdentifier(input?: string): string | undefined {
	return input ? titleCase(input) : undefined;
}
