import type { InventoryHighlight } from '@openautoforum/standards/vehicle';
import { Gauge, Tag, ThumbsUp } from 'lucide-react';
import { useIntl } from 'react-intl';
import { Badge } from '../../../shared/components/ui/Badge.js';
import type { InventoryVehicleSummary } from '../../types/inventory.js';
import { selectInventoryBadges } from '../../utils/highlights.js';
import { getInventoryStatusDisplay, StatusBadge } from './StatusBadge.js';

function HighlightBadge({ highlight }: { highlight: InventoryHighlight }) {
	const intl = useIntl();
	const known = ['GOOD_DEAL', 'PRICE_DROP', 'LOW_MILEAGE'].includes(highlight.code);
	const Icon = highlight.code === 'GOOD_DEAL' ? ThumbsUp : highlight.code === 'PRICE_DROP' ? Tag : Gauge;
	const text =
		known && !highlight.labelOverride
			? intl.formatMessage({
					id: `inventory.highlight.${highlight.code}`,
					defaultMessage: highlight.label,
				})
			: highlight.label;
	return (
		<Badge
			color={highlight.code === 'LOW_MILEAGE' ? 'info' : known ? 'success' : 'secondary'}
			variant={highlight.code === 'PRICE_DROP' ? 'solid' : 'soft'}
			className="h-auto min-h-5 max-w-full whitespace-normal py-1"
		>
			{known && <Icon aria-hidden className="h-3.5 w-3.5 shrink-0" />}
			<span
				className="min-w-0 break-words"
				lang={known && !highlight.labelOverride ? undefined : highlight.labelLocale}
			>
				{text}
			</span>
		</Badge>
	);
}

function InlineInventoryStatus({ label }: { label: string }) {
	const intl = useIntl();
	const status = getInventoryStatusDisplay(label);
	return (
		<span className="inline-flex items-center gap-2">
			<span aria-hidden className={`h-2 w-2 rounded-full ${status.dotClass}`} />
			<span className="text-sm text-secondary">{intl.formatMessage({ id: status.id, defaultMessage: label })}</span>
		</span>
	);
}

export function InventoryBadges({
	vehicle,
	statusVariant = 'badge',
}: {
	vehicle: Pick<InventoryVehicleSummary, 'statusLabel' | 'highlights' | 'presentation'>;
	statusVariant?: 'badge' | 'inline';
}) {
	const { showStatus, highlights } = selectInventoryBadges(vehicle);
	if (!showStatus && highlights.length === 0) return null;
	return (
		<div className="flex min-w-0 flex-wrap items-center gap-1.5">
			{showStatus &&
				(statusVariant === 'inline' ? (
					<InlineInventoryStatus label={vehicle.statusLabel} />
				) : (
					<StatusBadge label={vehicle.statusLabel} dotClassName="h-2.5 w-2.5" />
				))}
			{highlights.map((highlight) => (
				<HighlightBadge key={highlight.code} highlight={highlight} />
			))}
		</div>
	);
}

export function InventoryHighlightsNotice() {
	const intl = useIntl();
	return (
		<p className="mb-3 text-sm text-secondary">
			{intl.formatMessage({
				id: 'inventory.highlightsDemoNotice',
				defaultMessage: 'Vehicle highlights and previous prices are simulated for this demo.',
			})}
		</p>
	);
}
