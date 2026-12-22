import {
	type InventoryHighlightPolicy,
	InventoryHighlightPolicySchema,
	type InventoryVehicle,
} from '@openautoforum/brand-pack';
import { InventoryHighlightSchema, type InventoryHighlight } from '@openautoforum/standards/vehicle';
import { createLogger } from './logger.js';

const logger = createLogger('inventory-highlights');

// The policy schema is owned by brand-pack; re-exported for server callers.
export { InventoryHighlightPolicySchema, type InventoryHighlightPolicy };

export function resolveInventoryHighlights(
	vehicle: Pick<InventoryVehicle, 'highlights' | 'price' | 'priceBasis'>,
	policy?: InventoryHighlightPolicy,
	now = new Date(),
) {
	if (!policy?.enabled) return {};
	const order = [...policy.primaryOrder, ...policy.secondaryOrder];
	const byCode = new Map<string, InventoryHighlight>();
	const seen = new Set<string>();
	for (const raw of vehicle.highlights ?? []) {
		const parsed = InventoryHighlightSchema.safeParse(raw);
		if (!parsed.success) {
			logger.warn({ reason: 'invalid-highlight' }, 'Ignoring invalid inventory highlight');
			continue;
		}
		const highlight = parsed.data;
		if (!order.includes(highlight.code) || !policy.allowedSources.includes(highlight.source.kind)) continue;
		if (highlight.source.expiresAt && Date.parse(highlight.source.expiresAt) <= now.getTime()) continue;
		if (highlight.source.observedAt && Date.parse(highlight.source.observedAt) > now.getTime()) continue;
		const primary = policy.primaryOrder.includes(highlight.code);
		if (primary !== (highlight.category === 'COMMERCIAL')) continue;
		if (highlight.priceChange) {
			const { currentPrice, previousPrice } = highlight.priceChange;
			if (
				!vehicle.price ||
				highlight.priceChange.comparisonBasis !== (vehicle.priceBasis ?? 'LISTING_PRICE') ||
				currentPrice.value !== vehicle.price.value ||
				currentPrice.currencyCode !== vehicle.price.currencyCode ||
				previousPrice.currencyCode !== currentPrice.currencyCode ||
				currentPrice.value < 0 ||
				previousPrice.value <= currentPrice.value
			) {
				logger.warn(
					{ code: highlight.code, reason: 'inconsistent-price-change' },
					'Ignoring invalid inventory highlight',
				);
				continue;
			}
		}
		// Conflicting duplicate claims are omitted rather than arbitrarily choosing a source.
		if (seen.has(highlight.code)) {
			byCode.delete(highlight.code);
			continue;
		}
		seen.add(highlight.code);
		const override = policy.labels?.[highlight.code];
		byCode.set(
			highlight.code,
			override
				? {
						...highlight,
						label: override.label,
						labelLocale: override.locale,
						labelOverride: true,
					}
				: highlight,
		);
	}
	const highlights = order.flatMap((code) => {
		const highlight = byCode.get(code);
		return highlight ? [highlight] : [];
	});
	return {
		highlights: vehicle.highlights === undefined ? undefined : highlights,
		presentation: {
			policyVersion: policy.version,
			availabilityMode: policy.availabilityMode,
			maxPrimaryHighlights: policy.maxPrimaryHighlights,
			maxSecondaryHighlights: policy.maxSecondaryHighlights,
			highlightsAreSimulated: highlights.some((highlight) => highlight.source.kind === 'DEMO'),
		},
	};
}

export const inventoryHighlightGuidance = (brandName: string) =>
	`Listing highlights are server-provided classifications, independent of availability. Never invent highlights or infer their methodology. A DEMO source is simulated merchandising, not a real ${brandName} deal or price change. Preserve source and snapshot disclosures when explaining highlights.`;
