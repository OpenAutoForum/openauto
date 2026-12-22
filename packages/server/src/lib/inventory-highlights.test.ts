import type { InventoryHighlight } from '@openautoforum/standards/vehicle';
import { describe, expect, it } from 'vitest';
import {
	InventoryHighlightPolicySchema,
	resolveInventoryHighlights,
	type InventoryHighlightPolicy,
} from './inventory-highlights.js';

const policy: InventoryHighlightPolicy = {
	enabled: true,
	version: 'test-v1',
	availabilityMode: 'EXCEPTIONS_ONLY',
	primaryOrder: ['GOOD_DEAL', 'PRICE_DROP', 'LOW_MILEAGE', 'CLIENT:FEATURED'],
	secondaryOrder: ['CERTIFIED_PRE_OWNED'],
	maxPrimaryHighlights: 1,
	maxSecondaryHighlights: 0,
	allowedSources: ['PROVIDER', 'DEMO'],
};
const now = new Date('2026-10-23T12:00:00Z');
const price = { value: 20000, currencyCode: 'USD', displayValue: '$20,000' };
function highlight(code: string): InventoryHighlight {
	return {
		code,
		label: code,
		labelLocale: 'en-US',
		category: 'COMMERCIAL',
		source: { kind: 'PROVIDER', sourceId: 'test-feed' },
	};
}
function resolve(highlights: InventoryHighlight[] | undefined, custom = policy) {
	return resolveInventoryHighlights({ highlights, price }, custom, now);
}

describe('inventory highlight policy', () => {
	it('keeps legacy clients opt-in and distinguishes unknown eligibility from no matches', () => {
		expect(resolveInventoryHighlights({ highlights: [highlight('GOOD_DEAL')] })).toEqual({});
		expect(resolve([], { ...policy, enabled: false })).toEqual({});
		expect(resolve(undefined).highlights).toBeUndefined();
		expect(resolve([]).highlights).toEqual([]);
	});
	it('orders every eligible claim without discarding one hidden by the display limit', () => {
		const vehicle = [highlight('LOW_MILEAGE'), highlight('PRICE_DROP'), highlight('GOOD_DEAL')];
		expect(resolve(vehicle).highlights?.map((item) => item.code)).toEqual(['GOOD_DEAL', 'PRICE_DROP', 'LOW_MILEAGE']);
		expect(resolve(vehicle).presentation?.maxPrimaryHighlights).toBe(1);
		expect(
			resolve(vehicle, {
				...policy,
				primaryOrder: ['LOW_MILEAGE', 'GOOD_DEAL'],
			}).highlights?.map((item) => item.code),
		).toEqual(['LOW_MILEAGE', 'GOOD_DEAL']);
	});
	it('supports client codes and approved label overrides, filtering disabled codes and source kinds', () => {
		const custom = {
			...policy,
			labels: { 'CLIENT:FEATURED': { label: 'Featured car', locale: 'en-US' } },
		};
		expect(resolve([highlight('CLIENT:FEATURED')], custom).highlights?.[0].label).toBe('Featured car');
		expect(resolve([highlight('UNKNOWN')]).highlights).toEqual([]);
		expect(
			resolve([
				{
					...highlight('GOOD_DEAL'),
					source: { kind: 'RULE', sourceId: 'rule' },
				},
			]).highlights,
		).toEqual([]);
	});
	it('isolates malformed claims and removes all conflicting duplicates', () => {
		const bad = {
			...highlight('PRICE_DROP'),
			label: null,
		} as unknown as InventoryHighlight;
		expect(resolve([bad, highlight('LOW_MILEAGE')]).highlights?.map((item) => item.code)).toEqual(['LOW_MILEAGE']);
		expect(resolve([highlight('GOOD_DEAL'), highlight('GOOD_DEAL'), highlight('GOOD_DEAL')]).highlights).toEqual([]);
	});
	it('rejects invalid policy before serving a client', () => {
		expect(
			InventoryHighlightPolicySchema.safeParse({
				...policy,
				secondaryOrder: ['GOOD_DEAL'],
			}).success,
		).toBe(false);
		expect(
			InventoryHighlightPolicySchema.safeParse({
				...policy,
				maxPrimaryHighlights: 10,
			}).success,
		).toBe(false);
	});
	it('expires live claims at their exact boundary and never refreshes a snapshot by replaying it', () => {
		const source = {
			kind: 'PROVIDER' as const,
			sourceId: 'feed',
			expiresAt: now.toISOString(),
		};
		expect(resolve([{ ...highlight('PRICE_DROP'), source }]).highlights).toEqual([]);
		expect(
			resolve([
				{
					...highlight('PRICE_DROP'),
					source: { ...source, expiresAt: '2026-10-24T00:00:00Z' },
				},
			]).highlights,
		).toHaveLength(1);
		expect(
			resolve([
				{
					...highlight('GOOD_DEAL'),
					source: {
						...source,
						expiresAt: undefined,
						observedAt: '2026-10-24T00:00:00Z',
					},
				},
			]).highlights,
		).toEqual([]);
		const demo = {
			...highlight('GOOD_DEAL'),
			source: {
				kind: 'DEMO' as const,
				sourceId: 'demo',
				snapshotDate: '2026-10-16',
			},
		};
		expect(resolve([demo]).highlights?.[0].source.snapshotDate).toBe('2026-10-16');
		expect(resolve([demo]).presentation?.highlightsAreSimulated).toBe(true);
	});
	it('validates price comparison without modifying the current price or fabricating missing history', () => {
		const claim = highlight('PRICE_DROP');
		const withPrice = {
			...claim,
			priceChange: {
				currentPrice: price,
				previousPrice: { ...price, value: 21000 },
				comparisonBasis: 'LISTING_PRICE' as const,
			},
		};
		expect(resolve([claim]).highlights?.[0].priceChange).toBeUndefined();
		expect(resolve([withPrice]).highlights).toHaveLength(1);
		for (const previousPrice of [
			{ ...price },
			{ ...price, value: 19000 },
			{ ...price, value: 21000, currencyCode: 'MXN' },
		]) {
			expect(
				resolve([
					{
						...withPrice,
						priceChange: { ...withPrice.priceChange, previousPrice },
					},
				]).highlights,
			).toEqual([]);
		}
		expect(
			resolveInventoryHighlights({ highlights: [withPrice], price: { ...price, value: 18000 } }, policy, now)
				.highlights,
		).toEqual([]);
		const withFees = {
			...withPrice,
			priceChange: {
				...withPrice.priceChange,
				comparisonBasis: 'LISTING_PRICE_WITH_FEES' as const,
			},
		};
		expect(resolve([withFees]).highlights).toEqual([]);
		expect(
			resolveInventoryHighlights(
				{
					highlights: [withFees],
					price,
					priceBasis: 'LISTING_PRICE_WITH_FEES',
				},
				policy,
				now,
			).highlights,
		).toHaveLength(1);
		expect(price.value).toBe(20000);
	});
	it('keeps secondary classification separate from commercial placement', () => {
		const certified = {
			...highlight('CERTIFIED_PRE_OWNED'),
			category: 'CERTIFICATION' as const,
		};
		expect(resolve([certified]).highlights).toEqual([certified]);
		expect(resolve([{ ...certified, category: 'COMMERCIAL' }]).highlights).toEqual([]);
	});
});
