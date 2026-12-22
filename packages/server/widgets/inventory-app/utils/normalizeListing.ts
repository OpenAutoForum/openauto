/**
 * Listing-result normalization for the detail panel.
 *
 * Maps the InventoryGetListingOutput (camelCase, from @openautoforum/standards)
 * into the flat InventoryListingDetail the view layer renders.
 */

import { PLACEHOLDER_IMAGE } from '../assets/placeholders.js';
import type { InventoryListingDetail, PriceLine } from '../types/inventory.js';
import { type FormatterOptions, formatCurrencyPrecise, formatOdometerLabel } from './formatters.js';
import { asArray, isRecord, joinNonEmpty, pickFirstNumber, pickFirstString } from './helpers.js';
import { normalizeHighlights, normalizePresentation, previousPriceLabel } from './highlights.js';
import { getPriceLineLabel, isEmphasizedPriceLine, selectPrimaryPrice, shouldDisplayPriceLine } from './pricing.js';

export function normalizeListingPayload(
	raw: unknown,
	options: {
		fallbackBrand?: string;
		formatterOptions: FormatterOptions;
	},
): InventoryListingDetail | null {
	if (!isRecord(raw)) return null;

	const vehicleKey = pickFirstString(raw.vehicleKey, raw.vehicle_key, raw.key, raw.id);
	if (!vehicleKey) return null;

	const vehicleIdentifier = isRecord(raw.vehicleIdentifier) ? raw.vehicleIdentifier : {};
	const dealer = isRecord(raw.dealer) ? raw.dealer : {};
	const priceSummaries = asArray<Record<string, unknown>>(raw.vehiclePriceSummaries);
	const medias = asArray<Record<string, unknown>>(raw.vehicleMedias);
	const specs = isRecord(raw.vehicleSpecification) ? raw.vehicleSpecification : {};

	const imageUrls = medias
		.map((m) => pickFirstString(m.mediaHref, m.url, m.src))
		.filter((url): url is string => Boolean(url));

	// Canonical inventory model years are four-digit strings; keep number
	// handling local rather than accepting numeric strings for prices or readings.
	const yearValues = [raw.modelYear, vehicleIdentifier.modelYear];
	const modelYear = yearValues
		.map((value) => (typeof value === 'string' && /^\d{4}$/.test(value) ? Number(value) : pickFirstNumber(value)))
		.find((value) => value !== undefined);
	const make = pickFirstString(raw.make, vehicleIdentifier.make, options.fallbackBrand);
	const model = pickFirstString(raw.model, vehicleIdentifier.model);
	const trim = pickFirstString(raw.trim, vehicleIdentifier.trim);
	const subtitle = joinNonEmpty(
		[
			pickFirstString(specs.engineTypeDescription),
			pickFirstString(specs.driveTrain),
			pickFirstString(specs.transmission),
		],
		' \u2022 ',
	);

	// Map price summaries to raw price records for pricing helpers
	const rawPrices: Array<Record<string, unknown>> = priceSummaries.map((ps) => {
		const price = isRecord(ps.price) ? ps.price : {};
		return {
			type: pickFirstString(ps.vehiclePriceName),
			value: pickFirstNumber(price.value),
			display: pickFirstString(price.displayValue),
			currencyCode: pickFirstString(price.currencyCode),
			label: pickFirstString(ps.vehiclePriceName),
		};
	});

	const priceLines = normalizePriceLines(rawPrices, raw, options.formatterOptions);
	const selectedPrimary = selectPrimaryPrice(rawPrices);
	const primaryCurrencyCode =
		(rawPrices[0]?.currencyCode as string | undefined) ?? options.formatterOptions.currencyCode;
	const priceHeadline =
		selectedPrimary != null
			? (formatCurrencyPrecise(selectedPrimary, {
					locale: options.formatterOptions.locale,
					currencyCode: primaryCurrencyCode,
					distanceUnit: options.formatterOptions.distanceUnit,
				}) ??
				priceLines.find((line) => line.emphasis)?.amountLabel ??
				priceLines[priceLines.length - 1]?.amountLabel)
			: (priceLines.find((line) => line.emphasis)?.amountLabel ?? priceLines[priceLines.length - 1]?.amountLabel);

	const mileageLabel = formatOdometerLabel(raw.odometer, options.formatterOptions);

	const exteriorColor = isRecord(specs.exteriorColor) ? specs.exteriorColor : {};
	const interiorColor = isRecord(specs.interiorColor) ? specs.interiorColor : {};

	// Build dealer address from structured fields
	const dealerAddress = joinNonEmpty(
		[
			pickFirstString(dealer.street, dealer.address),
			joinNonEmpty([pickFirstString(dealer.city), pickFirstString(dealer.state), pickFirstString(dealer.zip)], ', '),
		],
		'\n',
	);

	return {
		vehicleKey,
		highlights: normalizeHighlights(raw.highlights),
		presentation: normalizePresentation(raw.presentation),
		previousPriceLabel: previousPriceLabel(
			normalizeHighlights(raw.highlights),
			selectedPrimary,
			primaryCurrencyCode,
			options.formatterOptions,
		),
		statusLabel: pickFirstString(raw.inventoryStatus, raw.statusLabel) ?? 'AVAILABLE',
		heroImageUrl: imageUrls[0] ?? PLACEHOLDER_IMAGE,
		imageUrls: imageUrls.length ? imageUrls : [PLACEHOLDER_IMAGE],
		modelYear,
		make,
		model,
		trim,
		subtitle,
		dealerName: pickFirstString(dealer.dealerName),
		dealerAddress,
		dealerPhone: pickFirstString(dealer.contactDetails, dealer.phone),
		dealerUrl: pickFirstString(dealer.website),
		listingUrl: pickFirstString(raw.listingHref),
		isInventorySnapshot: isRecord(raw.SYSTEM_CONSTRAINT) && raw.SYSTEM_CONSTRAINT.inventoryIsLive === false,
		vin: pickFirstString(vehicleIdentifier.vin),
		stockNumber: pickFirstString(vehicleIdentifier.stockNumber),
		exteriorColor: pickFirstString(exteriorColor.marketingName, exteriorColor.descColor),
		interiorColor: pickFirstString(interiorColor.marketingName, interiorColor.descColor),
		// Keep canonical fuel type enum code; UI layer is responsible for localization.
		fuelType: pickFirstString(specs.fuelType),
		transmission: pickFirstString(specs.transmission),
		driveTrain: pickFirstString(specs.driveTrain),
		bodyStyle: pickFirstString(specs.bodyStyle),
		engine: pickFirstString(specs.engineTypeDescription),
		mileageLabel,
		priceHeadline,
		priceLines,
	};
}

function normalizePriceLines(
	prices: Array<Record<string, unknown>>,
	_raw: Record<string, unknown>,
	formatterOptions: FormatterOptions,
): PriceLine[] {
	if (prices.length) {
		const normalized = prices
			.map((price, index) => {
				const label = getPriceLineLabel(price, index);
				const amountValue = pickFirstNumber(price.amount, price.value);
				const currencyCode = pickFirstString(price.currencyCode);
				const display = pickFirstString(price.display);
				let amountLabel: string;
				if (display) {
					// Prefer server-provided display value (already localized, may include
					// currency suffix like "MXN"). This string should contain only the
					// numeric amount + currency, not label prefixes like "MSRP".
					amountLabel = display;
				} else if (amountValue != null) {
					const formatted = formatCurrencyPrecise(amountValue, {
						locale: formatterOptions.locale,
						currencyCode: currencyCode ?? formatterOptions.currencyCode,
						distanceUnit: formatterOptions.distanceUnit,
					});
					amountLabel = formatted ?? 'Unavailable';
				} else {
					amountLabel = 'Unavailable';
				}
				const emphasis = isEmphasizedPriceLine(price, label);
				return { label, amountLabel, amountValue, emphasis };
			})
			.filter((line, index) => {
				if (!line.amountLabel || !shouldDisplayPriceLine(prices[index] ?? {})) return false;
				return true;
			});

		const finalIndex = normalized.findIndex((line) => /final|sale|total/i.test(line.label));
		if (finalIndex >= 0) normalized[finalIndex].emphasis = true;
		if (!normalized.some((line) => line.emphasis) && normalized.length) {
			normalized[normalized.length - 1].emphasis = true;
		}
		return normalized;
	}

	return [];
}
