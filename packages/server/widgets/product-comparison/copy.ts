import { useIntl } from 'react-intl';

/** Comparison copy from the shared widget catalogs (`comparison.*`). */
export function useComparisonCopy() {
	const intl = useIntl();
	const t = (id: string, values?: Record<string, string | number>) => intl.formatMessage({ id }, values);
	return {
		locale: intl.locale,
		text: {
			loading: t('comparison.loading'),
			empty: t('comparison.empty'),
			select: t('comparison.select'),
			vehicleCount: (count: number) => t('comparison.vehicleCount', { count }),
			subtitle: t('comparison.subtitle'),
			left: t('comparison.scrollLeft'),
			right: t('comparison.scrollRight'),
			image: t('comparison.noImage'),
			inventory: t('comparison.viewInventory'),
			inventoryFor: (vehicle: string) => t('comparison.viewInventoryFor', { vehicle }),
			price: t('comparison.referencePrice'),
			msrp: t('comparison.msrp'),
		},
	};
}

/** Only explicit markets override the legacy USD catalog currency. */
export function formatComparisonPrice(value: number, locale: string, currency = 'USD') {
	return new Intl.NumberFormat(locale, {
		style: 'currency',
		currency,
		maximumFractionDigits: 2,
	}).format(value);
}
export function getComparisonCurrency() {
	return typeof window === 'undefined'
		? 'USD'
		: ((
				window as unknown as {
					__OPEN_AUTO_CONFIG__?: { market?: { currency?: string } };
				}
			).__OPEN_AUTO_CONFIG__?.market?.currency ?? 'USD');
}
