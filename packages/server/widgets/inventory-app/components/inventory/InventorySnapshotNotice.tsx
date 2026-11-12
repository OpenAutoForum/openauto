import { useIntl } from 'react-intl';
import { useLocale } from '../../../shared/hooks/use-display-mode.js';
import { readOpenAutoConfig, resolveLocalized } from '../../../shared/utils/open-auto-config.js';

/** Formats an ISO 8601 snapshot date for `locale`; date-only values stay on their calendar day. Anything else is returned as is. */
export function formatSnapshotDate(asOf: string, locale: string): string {
	const value = asOf.trim();
	if (!/^\d{4}-\d{2}-\d{2}(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(value)) return asOf;
	const dateOnly = value.length === 10;
	const date = new Date(dateOnly ? `${value}T00:00:00Z` : value);
	if (Number.isNaN(date.getTime())) return asOf;
	try {
		return new Intl.DateTimeFormat(locale, {
			year: 'numeric',
			month: 'long',
			day: 'numeric',
			...(dateOnly && { timeZone: 'UTC' }),
		}).format(date);
	} catch {
		return asOf;
	}
}

/** The pack's localized `notices.inventory`, else a generic notice dated by `inventorySnapshot.asOf`. */
export function InventorySnapshotNotice() {
	const intl = useIntl();
	const locale = useLocale();
	const brand = readOpenAutoConfig()?.brand;
	const notice = resolveLocalized(brand?.notices?.inventory, locale, brand?.defaultLocale);
	return (
		<p className="mb-3 text-sm text-secondary">
			{notice ??
				intl.formatMessage(
					{
						id: 'inventory.snapshotNotice',
						defaultMessage:
							'Demo inventory snapshot from {brand} as of {asOf}. Verify current price and availability in the vehicle listing. Contact and scheduling are simulated.',
					},
					{ brand: brand?.name ?? '', asOf: formatSnapshotDate(brand?.inventorySnapshot?.asOf ?? '', locale) },
				)}
		</p>
	);
}

/** True when the active pack declares an inventory snapshot or an inventory notice. */
export function hasInventorySnapshotNotice(): boolean {
	const brand = readOpenAutoConfig()?.brand;
	return Boolean(brand?.inventorySnapshot || brand?.notices?.inventory);
}
