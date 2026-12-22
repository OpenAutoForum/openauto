import type { InventoryHighlight } from '@openautoforum/standards/vehicle';
import type { InventoryPresentation } from '@openautoforum/standards/vehicle/operations';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createIntl, RawIntlProvider } from 'react-intl';
import { describe, expect, it } from 'vitest';
import en from '../../shared/i18n/messages/en-US.js';
import es from '../../shared/i18n/messages/es-MX.js';
import pt from '../../shared/i18n/messages/pt-BR.js';
import { InventoryBadges, InventoryHighlightsNotice } from '../components/inventory/InventoryBadges.js';
import { VehicleCard } from '../components/inventory/VehicleCard.js';
import { normalizeHighlights, selectInventoryBadges } from './highlights.js';
import { buildInventoryModelContext } from './model-context.js';
import { normalizeListingPayload } from './normalizeListing.js';
import { normalizeSearchPayload } from './normalizeSearch.js';

const highlight: InventoryHighlight = {
	code: 'GOOD_DEAL',
	label: 'Good Deal',
	labelLocale: 'en-US',
	category: 'COMMERCIAL',
	source: { kind: 'DEMO', sourceId: 'demo-v1', snapshotDate: '2026-10-16' },
};
const price = { value: 20000, displayValue: '$20,000', currencyCode: 'USD' };
const drop: InventoryHighlight = {
	...highlight,
	code: 'PRICE_DROP',
	label: 'Price Drop',
	priceChange: {
		currentPrice: price,
		previousPrice: { ...price, value: 21000 },
		comparisonBasis: 'LISTING_PRICE',
	},
};
const presentation: InventoryPresentation = {
	policyVersion: 'demo-v1',
	availabilityMode: 'EXCEPTIONS_ONLY',
	maxPrimaryHighlights: 1,
	maxSecondaryHighlights: 0,
};
const formatterOptions = {
	locale: 'en-US',
	currencyCode: 'USD',
	distanceUnit: 'mi' as const,
};
const result = {
	vehicleKey: 'one',
	inventoryStatus: 'AVAILABLE',
	price: { prices: [price] },
	highlights: [highlight, drop],
};
const listing = {
	vehicleKey: 'one',
	inventoryStatus: 'AVAILABLE',
	vehiclePriceSummaries: [{ vehiclePriceName: 'Retail', price }],
	highlights: [highlight, drop],
	presentation,
};

function render(node: ReactNode, locale = 'en-US', messages = en) {
	return renderToStaticMarkup(createElement(RawIntlProvider, { value: createIntl({ locale, messages }) }, node));
}

describe('inventory highlights in widgets', () => {
	it('preserves all eligible highlights through search, detail and model context', () => {
		const searchState = normalizeSearchPayload(
			{ totalResults: 1, results: [result], presentation },
			{ formatterOptions },
		);
		const detail = normalizeListingPayload(listing, { formatterOptions });
		expect(searchState.vehicles[0].highlights).toEqual([highlight, drop]);
		expect(detail?.highlights).toEqual(searchState.vehicles[0].highlights);
		expect(searchState.meta.highlightsAreSimulated).toBe(true);
		const context = buildInventoryModelContext({
			searchState,
			searchInput: {},
			selectedVehicleKey: 'one',
			detailState: { vehicleKey: 'one', detail, loading: false, error: null },
		});
		expect(context.selectedVehicle?.highlights).toEqual([highlight, drop]);
		expect(context.selectedVehicle?.status).toBe('AVAILABLE');
		expect(context.inventorySearch.visibleVehicles[0]?.highlights).toEqual([highlight, drop]);
	});
	it.each([false, true])(
		'replaces routine availability in sidebar=%s while preserving the current and previous prices',
		(sidebarLayout) => {
			const { vehicles } = normalizeSearchPayload({ results: [result], presentation }, { formatterOptions });
			const html = render(
				<VehicleCard
					vehicle={vehicles[0]}
					fallbackBrand="Demo"
					loading={false}
					selected={false}
					onView={() => {}}
					sidebarLayout={sidebarLayout}
				/>,
			);
			expect(html).toContain('Good Deal');
			expect(html).not.toContain('At Dealer');
			expect(html).not.toContain('Price Drop');
			expect(html).toContain('$20,000');
			expect(html).toContain(sidebarLayout ? '$21,000.00' : '$21,000');
			expect(html).toContain('<del');
			expect(vehicles[0].numericPrice).toBe(20000);
			expect(normalizeListingPayload(listing, { formatterOptions })?.previousPriceLabel).toBe('$21,000.00');
		},
	);
	it('keeps legacy rendering and allows a card without a commercial badge', () => {
		expect(render(<InventoryBadges vehicle={{ statusLabel: 'AVAILABLE' }} />)).toContain('At Dealer');
		expect(render(<InventoryBadges vehicle={{ statusLabel: 'AVAILABLE', presentation, highlights: [] }} />)).toBe('');
		expect(
			render(
				<InventoryBadges
					vehicle={{
						statusLabel: 'AVAILABLE',
						presentation,
						highlights: undefined,
					}}
				/>,
			),
		).toBe('');
	});
	it.each(['IN_TRANSIT', 'RESERVED', 'SALES_HOLD', 'UNKNOWN', 'SOLD'])(
		'never suppresses exceptional status %s',
		(statusLabel) => {
			const selected = selectInventoryBadges({
				statusLabel,
				highlights: [highlight, drop],
				presentation,
			});
			expect(selected.showStatus).toBe(true);
			expect(selected.highlights).toEqual([]);
		},
	);
	it('localizes known codes and safely renders an unknown code as plain fallback text', () => {
		for (const [locale, messages, expected] of [
			['en-US', en, 'Good Deal'],
			['pt-BR', pt, 'Boa oferta'],
			['es-MX', es, 'Buena oferta'],
		] as const) {
			expect(
				render(
					<InventoryBadges
						vehicle={{
							statusLabel: 'AVAILABLE',
							presentation,
							highlights: [highlight],
						}}
					/>,
					locale,
					messages,
				),
			).toContain(expected);
		}
		const html = render(
			<InventoryBadges
				vehicle={{
					statusLabel: 'AVAILABLE',
					presentation,
					highlights: [
						{
							...highlight,
							code: 'CLIENT:FEATURED',
							label: '<script>example</script>',
						},
					],
				}}
			/>,
		);
		expect(html).toContain('&lt;script&gt;');
		expect(html).not.toContain('<script>');
		expect(render(<InventoryHighlightsNotice />)).toContain('simulated');
		expect(
			render(
				<InventoryBadges
					vehicle={{
						statusLabel: 'AVAILABLE',
						presentation,
						highlights: [{ ...highlight, label: 'Preferred value', labelOverride: true }],
					}}
				/>,
			),
		).toContain('Preferred value');
	});
	it('isolates invalid highlights and rejects inconsistent comparison prices', () => {
		expect(normalizeHighlights([{ ...highlight, label: null }, highlight])).toEqual([highlight]);
		const invalid = {
			...drop,
			priceChange: {
				...drop.priceChange,
				previousPrice: { ...price, value: 19000 },
			},
		};
		const search = normalizeSearchPayload(
			{
				results: [{ ...result, highlights: [invalid] }],
				presentation: { ...presentation, maxPrimaryHighlights: 100 },
			},
			{ formatterOptions },
		);
		expect(search.vehicles[0].previousPriceLabel).toBeUndefined();
		expect(search.vehicles[0].presentation).toBeUndefined();
	});
});
