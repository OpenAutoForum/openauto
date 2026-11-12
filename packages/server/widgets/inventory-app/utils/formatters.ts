import { isRecord, pickFirstNumber, pickFirstString, titleCase } from './helpers.js';

export type FormatterOptions = {
	locale: string;
	currencyCode: string;
	distanceUnit: 'mi' | 'km';
};

function convertDistance(value: number, distanceUnit: FormatterOptions['distanceUnit']): number {
	return distanceUnit === 'km' ? value * 1.60934 : value;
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

export function formatDistance(value: number | undefined, options: FormatterOptions): string | undefined {
	if (value == null) return undefined;
	const converted = convertDistance(value, options.distanceUnit);
	const formatted = new Intl.NumberFormat(options.locale, {
		maximumFractionDigits: converted < 10 ? 1 : 0,
	}).format(converted);
	if (options.distanceUnit === 'mi') {
		const unitLabel = Math.round(converted) === 1 ? 'mile' : 'miles';
		return `${formatted} ${unitLabel}`;
	}
	return `${formatted} ${options.distanceUnit}`;
}

/**
 * Formats an odometer reading for display.
 *
 * Unlike formatDistance, this keeps the unit the provider reported: an
 * odometer already carries its own uom, so converting it would misstate how
 * far the vehicle has been driven.
 */
export function formatOdometerLabel(odometer: unknown, options: FormatterOptions): string | undefined {
	const reading = isRecord(odometer) ? odometer : {};
	const display = pickFirstString(reading.display);
	if (display) return display;

	const value = pickFirstNumber(reading.value);
	if (value == null) return undefined;

	const unit = pickFirstString(reading.uom) ?? 'mi';
	return `${new Intl.NumberFormat(options.locale).format(value)} ${unit}`;
}

export function formatLabelFromIdentifier(input?: string): string | undefined {
	if (!input) return undefined;
	return titleCase(input);
}
