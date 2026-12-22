import type { MetricValue } from '@openautoforum/standards/shared';
import { useIntl } from 'react-intl';
import { useLocale } from '../hooks/use-display-mode';
import messages from '../i18n/shared-scheduler-messages';
import { formatAddress, formatDistanceWithUnit, getMarket, metricUnit, metricValue } from '../utils/formatters';
import { SelectableCard, SelectedCheckmark } from './SelectableCard';
import { EmptyState } from './StepStates';
import { Badge } from './ui';

export interface DealerStepDealer {
	id: string;
	name: string;
	address: {
		street: string;
		city: string;
		state: string;
		zipCode: string;
	};
	phone: string;
	distance?: number | MetricValue;
}

export interface DealerStepCustomer {
	preferredDealerId?: string;
}

interface SelectDealerStepProps {
	dealers: DealerStepDealer[];
	customer: DealerStepCustomer;
	selectedDealerId: string | null;
	onSelect: (dealerId: string) => void;
	isLoading?: boolean;
	title?: string;
	subtitle?: string;
	emptyTitle?: string;
	emptyMessage?: string;
}

export function SelectDealerStep({
	dealers,
	customer,
	selectedDealerId,
	onSelect,
	isLoading,
	title,
	subtitle,
	emptyTitle,
	emptyMessage,
}: SelectDealerStepProps) {
	const locale = useLocale();
	const intl = useIntl();
	const message = (id: string) => intl.formatMessage({ id, defaultMessage: messages['en-US'][id] });

	if (dealers.length === 0) {
		return (
			<EmptyState
				icon="📍"
				title={emptyTitle ?? message('scheduler.dealer.emptyTitle')}
				message={emptyMessage ?? message('scheduler.dealer.emptyMessage')}
			/>
		);
	}

	const comparisonDistance = (distance: DealerStepDealer['distance']) => {
		const value = metricValue(distance);
		if (value === undefined) return Number.POSITIVE_INFINITY;
		return metricUnit(distance, 'mi') === 'km' ? value / 1.60934 : value;
	};
	const sortedDealers = [...dealers].sort((dealerA, dealerB) => {
		if (dealerA.id === customer.preferredDealerId) return -1;
		if (dealerB.id === customer.preferredDealerId) return 1;
		return comparisonDistance(dealerA.distance) - comparisonDistance(dealerB.distance);
	});

	const formatDistanceDisplay = (distance: DealerStepDealer['distance']) => {
		const formatted = formatDistanceWithUnit(distance, locale, getMarket());
		return formatted || null;
	};

	return (
		<div className="space-y-4">
			<div>
				<h3 className="text-lg font-semibold">{title ?? message('scheduler.dealer.title')}</h3>
				<p className="text-sm text-secondary">{subtitle ?? message('scheduler.dealer.subtitle')}</p>
			</div>
			<div className="grid gap-3">
				{sortedDealers.map((dealer) => {
					const isSelected = selectedDealerId === dealer.id;
					const isPreferred = dealer.id === customer.preferredDealerId;

					return (
						<SelectableCard
							key={dealer.id}
							id={dealer.id}
							isSelected={isSelected}
							isHighlighted={isPreferred && !isSelected}
							onSelect={() => onSelect(dealer.id)}
							isDisabled={isLoading}
						>
							<div className="flex items-start justify-between gap-2">
								<div className="flex-1 min-w-0">
									<h4 className="font-semibold text-default">{dealer.name}</h4>
									<p className="text-sm text-secondary mt-1">{formatAddress(dealer.address)}</p>
								</div>
								<div className="flex flex-col items-end gap-1">
									{isPreferred && <Badge color="accent">{message('scheduler.dealer.preferred')}</Badge>}
									{isSelected && <SelectedCheckmark />}
								</div>
							</div>
							<div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-secondary">
								{dealer.distance !== undefined && (
									<span className="flex items-center gap-1">
										<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
											<title>{message('scheduler.distance')}</title>
											<path
												strokeLinecap="round"
												strokeLinejoin="round"
												strokeWidth={2}
												d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
											/>
											<path
												strokeLinecap="round"
												strokeLinejoin="round"
												strokeWidth={2}
												d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
											/>
										</svg>
										{formatDistanceDisplay(dealer.distance)}
									</span>
								)}
								<span className="flex items-center gap-1">
									<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
										<title>{message('scheduler.phone')}</title>
										<path
											strokeLinecap="round"
											strokeLinejoin="round"
											strokeWidth={2}
											d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
										/>
									</svg>
									{dealer.phone}
								</span>
							</div>
						</SelectableCard>
					);
				})}
			</div>
		</div>
	);
}
