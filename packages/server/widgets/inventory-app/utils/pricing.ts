/**
 * Pricing helpers for listing detail views.
 *
 * Upstream price summaries can contain multiple buckets. These helpers
 * centralize the rules for selecting the primary price and building
 * display-ready price lines.
 */

import { pickFirstNumber, pickFirstString } from './helpers.js';

type RawPrice = Record<string, unknown>;

const PRICE_TYPE_PRIORITY = ['final', 'sale', 'list', 'msrp', 'retail', 'internet'] as const;

function normalizePriceType(value: unknown): string | undefined {
	const type = pickFirstString(value);
	return type?.trim().toLowerCase() || undefined;
}

function getPriceValue(price: RawPrice): number | undefined {
	return pickFirstNumber(price.amount, price.value);
}

function hasDisplayableKnownType(price: RawPrice): boolean {
	const type = normalizePriceType(price.type);
	return Boolean(type && type !== 'unknown');
}

export function selectPrimaryPrice(
	prices: RawPrice[],
	rawFinalPrice?: unknown,
	rawPrice?: unknown,
): number | undefined {
	const explicit = pickFirstNumber(rawFinalPrice, rawPrice);
	if (explicit != null && explicit >= 0) return explicit;

	for (const type of PRICE_TYPE_PRIORITY) {
		const match = prices.find((price) => normalizePriceType(price.type) === type);
		const value = match ? getPriceValue(match) : undefined;
		if (value != null && value >= 0) return value;
	}

	const knownPositive = prices.find((price) => {
		const value = getPriceValue(price);
		return hasDisplayableKnownType(price) && value != null && value >= 0;
	});
	if (knownPositive) return getPriceValue(knownPositive);

	const anyPositive = prices.find((price) => {
		const value = getPriceValue(price);
		return value != null && value >= 0;
	});
	return anyPositive ? getPriceValue(anyPositive) : undefined;
}

export function shouldDisplayPriceLine(price: RawPrice): boolean {
	const value = getPriceValue(price);
	const label = pickFirstString(price.label, price.name);
	const type = normalizePriceType(price.type);

	if (value == null) return false;
	if (label) return true;
	if (!type || type === 'unknown') return value >= 0;
	return true;
}

export function getPriceLineLabel(price: RawPrice, index: number): string {
	const explicitLabel = pickFirstString(price.label, price.name);
	if (explicitLabel) return explicitLabel;

	const type = normalizePriceType(price.type);
	switch (type) {
		case 'final':
			return 'Final Price';
		case 'sale':
			return 'Sale Price';
		case 'list':
			return 'List Price';
		case 'msrp':
			return 'MSRP';
		case 'retail':
			return 'Retail Price';
		case 'internet':
			return 'Internet Price';
		default:
			return `Price ${index + 1}`;
	}
}

export function isEmphasizedPriceLine(price: RawPrice, label: string): boolean {
	const type = normalizePriceType(price.type);
	return Boolean(price.emphasis) || type === 'final' || /final|sale|price|total/i.test(label);
}
