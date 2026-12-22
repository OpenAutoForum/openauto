import type { InventoryHighlight } from '@openautoforum/standards/vehicle';
import type { InventoryPresentation } from '@openautoforum/standards/vehicle/operations';
import { type FormatterOptions, formatCurrencyPrecise } from './formatters.js';
import { isRecord } from './helpers.js';

// The MCP validates the full contract. Guard independently so malformed optional
// merchandising cannot prevent a legacy or cached vehicle from rendering.
export function normalizeHighlights(raw: unknown): InventoryHighlight[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	return raw
		.filter(
			(value): value is InventoryHighlight =>
				isRecord(value) &&
				typeof value.code === 'string' &&
				/^[A-Z][A-Z0-9_]*(?::[A-Z][A-Z0-9_]*)?$/.test(value.code) &&
				value.code.length <= 80 &&
				typeof value.label === 'string' &&
				value.label.trim().length > 0 &&
				value.label.length <= 80 &&
				typeof value.labelLocale === 'string' &&
				['COMMERCIAL', 'CERTIFICATION', 'POWERTRAIN'].includes(String(value.category)) &&
				isRecord(value.source) &&
				['PROVIDER', 'RULE', 'DEMO'].includes(String(value.source.kind)) &&
				typeof value.source.sourceId === 'string',
		)
		.slice(0, 12);
}

export function normalizePresentation(raw: unknown): InventoryPresentation | undefined {
	if (
		!isRecord(raw) ||
		typeof raw.policyVersion !== 'string' ||
		!['ALWAYS', 'EXCEPTIONS_ONLY'].includes(String(raw.availabilityMode)) ||
		!Number.isInteger(raw.maxPrimaryHighlights) ||
		Number(raw.maxPrimaryHighlights) < 0 ||
		Number(raw.maxPrimaryHighlights) > 3 ||
		!Number.isInteger(raw.maxSecondaryHighlights) ||
		Number(raw.maxSecondaryHighlights) < 0 ||
		Number(raw.maxSecondaryHighlights) > 3
	)
		return undefined;
	return raw as InventoryPresentation;
}

export function selectInventoryBadges(vehicle: {
	statusLabel: string;
	highlights?: InventoryHighlight[];
	presentation?: InventoryPresentation;
}) {
	const { presentation, highlights = [] } = vehicle;
	const exceptional = vehicle.statusLabel.toUpperCase() !== 'AVAILABLE';
	return {
		showStatus: !presentation || presentation.availabilityMode === 'ALWAYS' || exceptional,
		highlights:
			!presentation || exceptional
				? []
				: [
						...highlights
							.filter((highlight) => highlight.category === 'COMMERCIAL')
							.slice(0, presentation.maxPrimaryHighlights),
						...highlights
							.filter((highlight) => highlight.category !== 'COMMERCIAL')
							.slice(0, presentation.maxSecondaryHighlights),
					],
	};
}

export function previousPriceLabel(
	highlights: InventoryHighlight[] | undefined,
	currentPrice: number | undefined,
	currencyCode: string | undefined,
	formatterOptions: FormatterOptions,
): string | undefined {
	const change = highlights?.find((highlight) => highlight.code === 'PRICE_DROP')?.priceChange;
	if (!isRecord(change) || !isRecord(change.currentPrice) || !isRecord(change.previousPrice)) return undefined;
	const previous = change.previousPrice;
	if (
		change.currentPrice.value !== currentPrice ||
		change.currentPrice.currencyCode !== currencyCode ||
		previous.currencyCode !== currencyCode ||
		typeof previous.value !== 'number' ||
		!Number.isFinite(previous.value) ||
		currentPrice === undefined ||
		currentPrice < 0 ||
		previous.value <= currentPrice
	)
		return undefined;
	return formatCurrencyPrecise(previous.value, {
		...formatterOptions,
		currencyCode: currencyCode ?? formatterOptions.currencyCode,
	});
}
