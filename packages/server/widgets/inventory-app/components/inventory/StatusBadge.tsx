import { useIntl } from 'react-intl';
import { Badge } from '../../../shared/components/ui/Badge.js';

const DEFAULT_STATUS = {
	id: 'inventory.status.contactDealer',
	dotClass: 'bg-current text-tertiary',
};

const STATUS_DISPLAY: Record<string, { id: string; dotClass: string }> = {
	available: {
		id: 'inventory.status.available',
		dotClass: 'bg-current text-success',
	},
	in_transit: {
		id: 'inventory.status.inTransit',
		dotClass: 'bg-current text-warning',
	},
	on_order: {
		id: 'inventory.status.onOrder',
		dotClass: 'bg-current text-info',
	},
	reserved: {
		id: 'inventory.status.reserved',
		dotClass: 'bg-current text-warning',
	},
	on_hold: {
		id: 'inventory.status.onHold',
		dotClass: 'bg-current text-warning',
	},
	sales_hold: {
		id: 'inventory.status.salesHold',
		dotClass: 'bg-current text-warning',
	},
	unavailable: DEFAULT_STATUS,
	unknown: DEFAULT_STATUS,
};

export function getInventoryStatusDisplay(label: string) {
	return STATUS_DISPLAY[label.toLowerCase()] ?? DEFAULT_STATUS;
}

export function StatusBadge({ label, dotClassName }: { label: string; dotClassName?: string }) {
	const intl = useIntl();
	const mapped = getInventoryStatusDisplay(label);
	const text = intl.formatMessage({
		id: mapped.id,
		defaultMessage: label,
	});

	return (
		<Badge variant="soft" className="bg-transparent">
			<span aria-hidden className={`h-2 w-2 rounded-full ${mapped.dotClass} ${dotClassName ?? ''}`} />
			{text}
		</Badge>
	);
}
