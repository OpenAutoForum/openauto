import { FormattedMessage, useIntl } from 'react-intl';
import { EmptyState, SelectableCard, StepHeader } from '../../shared/components';
import { Badge } from '../../shared/components/ui';
import { BookingError } from '../components/BookingError.js';
import { HelpButton } from '../components/HelpPanel.js';
import type { TransportOption } from '../types.js';
import { formatBookingPrice } from '../utils.js';

interface TransportStepProps {
	options: TransportOption[];
	selectedCode: string | null;
	onSelect: (code: string) => void;
	onHelp: () => void;
	isLoading?: boolean;
	error?: string | null;
	onRetry?: () => void;
}

export function TransportStep({
	options,
	selectedCode,
	onSelect,
	onHelp,
	isLoading,
	error,
	onRetry,
}: TransportStepProps) {
	const intl = useIntl();
	const t = (id: string) => intl.formatMessage({ id });
	if (isLoading && !options.length) return null;
	if (error) return <BookingError step="transport" onRetry={onRetry} />;
	const available = options.filter((option) => option.isAvailable);
	if (!available.length)
		return (
			<EmptyState icon="🚗" title={t('booking.transport.empty.title')} message={t('booking.transport.empty.body')} />
		);
	return (
		<div className="space-y-4">
			<StepHeader
				title={t('booking.transport.title')}
				subtitle={t('booking.transport.subtitle')}
				trailing={<HelpButton onClick={onHelp} />}
			/>
			<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
				{available.map((option) => (
					<SelectableCard
						key={option.code}
						id={option.code}
						isSelected={selectedCode === option.code}
						onSelect={() => onSelect(option.code)}
						isDisabled={isLoading}
					>
						<h4 className="font-semibold text-default mb-2">{option.name}</h4>
						<p className="text-sm text-secondary mb-3">{option.description}</p>
						<div className="flex flex-wrap gap-2">
							{option.estimatedCost === 0 ? (
								<Badge color="success">
									<FormattedMessage id="booking.transport.free" />
								</Badge>
							) : (
								<Badge color="secondary">
									{formatBookingPrice(option.estimatedCost, intl.locale, option.currency)}
								</Badge>
							)}
							{option.isValet && (
								<Badge color="discovery">
									<FormattedMessage id="booking.transport.valet" />
								</Badge>
							)}
							{option.isLoanerAvailable && (
								<Badge color="info">
									<FormattedMessage id="booking.transport.loaner" />
								</Badge>
							)}
							{selectedCode === option.code && (
								<Badge color="info">
									<FormattedMessage id="booking.selected" />
								</Badge>
							)}
						</div>
					</SelectableCard>
				))}
			</div>
		</div>
	);
}
