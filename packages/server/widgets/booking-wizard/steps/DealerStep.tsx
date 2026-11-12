import { FormattedMessage, useIntl } from 'react-intl';
import { EmptyState, SelectableCard, SelectedCheckmark, StepHeader } from '../../shared/components';
import { Badge } from '../../shared/components/ui';
import { metricUnit, metricValue, getMarket } from '../../shared/utils/formatters.js';
import { BookingError } from '../components/BookingError.js';
import { HelpButton } from '../components/HelpPanel.js';
import type { Dealer } from '../types.js';
import { formatBookingMetric } from '../utils.js';

interface DealerStepProps {
	dealers: Dealer[];
	selectedDealerId: string | null;
	preferredDealerId?: string;
	onSelect: (dealerId: string) => void;
	onHelp: () => void;
	isLoading?: boolean;
	error?: string | null;
	onRetry?: () => void;
}

export function DealerStep({
	dealers,
	selectedDealerId,
	preferredDealerId,
	onSelect,
	onHelp,
	isLoading,
	error,
	onRetry,
}: DealerStepProps) {
	const intl = useIntl();
	const t = (id: string) => intl.formatMessage({ id });
	if (isLoading && !dealers.length) return null;
	if (error) return <BookingError step="dealer" onRetry={onRetry} />;
	if (!dealers.length)
		return <EmptyState icon="📍" title={t('booking.dealer.empty.title')} message={t('booking.dealer.empty.body')} />;
	const miles = (dealer: Dealer) =>
		dealer.distance === undefined
			? Number.POSITIVE_INFINITY
			: (metricValue(dealer.distance) ?? 0) /
				(metricUnit(dealer.distance, getMarket().distanceUnit) === 'km' ? 1.60934 : 1);
	const sorted = [...dealers].sort((a, b) =>
		a.id === preferredDealerId ? -1 : b.id === preferredDealerId ? 1 : miles(a) - miles(b),
	);
	return (
		<div className="space-y-4">
			<StepHeader
				title={t('booking.dealer.title')}
				subtitle={t('booking.dealer.subtitle')}
				trailing={<HelpButton onClick={onHelp} />}
			/>
			<div className="grid gap-3">
				{sorted.map((dealer) => {
					const selected = selectedDealerId === dealer.id;
					const preferred = preferredDealerId === dealer.id;
					return (
						<SelectableCard
							key={dealer.id}
							id={dealer.id}
							isSelected={selected}
							isHighlighted={preferred && !selected}
							onSelect={() => onSelect(dealer.id)}
							isDisabled={isLoading}
						>
							<div className="flex items-start justify-between gap-2">
								<div className="flex-1 min-w-0">
									<h4 className="font-semibold text-default">{dealer.name}</h4>
									<p className="text-sm text-secondary mt-1">
										{dealer.address.street}, {dealer.address.city}, {dealer.address.state} {dealer.address.zipCode}
									</p>
								</div>
								<div className="flex flex-col items-end gap-1">
									{preferred && (
										<Badge color="accent">
											<FormattedMessage id="booking.dealer.preferred" />
										</Badge>
									)}
									{selected && <SelectedCheckmark />}
								</div>
							</div>
							<div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-secondary">
								{dealer.distance !== undefined && (
									<span>
										<span className="sr-only">{t('booking.dealer.distance')}: </span>
										{formatBookingMetric(dealer.distance, intl.locale)}
									</span>
								)}
								{dealer.phone && (
									<span>
										<span className="sr-only">{t('booking.dealer.phone')}: </span>
										{dealer.phone}
									</span>
								)}
							</div>
						</SelectableCard>
					);
				})}
			</div>
		</div>
	);
}
