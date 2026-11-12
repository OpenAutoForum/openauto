import { FormattedMessage, useIntl } from 'react-intl';
import { EmptyState, SelectableCard, StepHeader } from '../../shared/components';
import { Badge, Button } from '../../shared/components/ui';
import { BookingError } from '../components/BookingError.js';
import { HelpButton } from '../components/HelpPanel.js';
import type { Service } from '../types.js';
import { formatBookingPrice } from '../utils.js';

interface ServiceStepProps {
	services: Service[];
	selectedIds: string[];
	onSelect: (ids: string[]) => void;
	onContinue: () => void;
	onHelp: () => void;
	isLoading?: boolean;
	error?: string | null;
	onRetry?: () => void;
}

export function ServiceStep({
	services,
	selectedIds,
	onSelect,
	onContinue,
	onHelp,
	isLoading,
	error,
	onRetry,
}: ServiceStepProps) {
	const intl = useIntl();
	const t = (id: string) => intl.formatMessage({ id });
	if (isLoading && !services.length) return null;
	if (error) return <BookingError step="services" onRetry={onRetry} />;
	if (!services.length)
		return (
			<EmptyState icon="🔧" title={t('booking.services.empty.title')} message={t('booking.services.empty.body')} />
		);
	const toggle = (id: string) =>
		onSelect(selectedIds.includes(id) ? selectedIds.filter((selected) => selected !== id) : [...selectedIds, id]);
	const selected = services.filter((service) => selectedIds.includes(service.id));
	const total = selected.reduce((sum, service) => sum + (service.priceEstimate.amount ?? 0), 0);
	const sorted = [...services].sort(
		(a, b) =>
			Number(!!b.isPopular) - Number(!!a.isPopular) || (a.category ?? '').localeCompare(b.category ?? '', intl.locale),
	);
	return (
		<div className="space-y-4">
			<StepHeader
				title={t('booking.services.title')}
				subtitle={t('booking.services.subtitle')}
				trailing={<HelpButton onClick={onHelp} />}
			/>
			<div className="grid gap-3">
				{sorted.map((service) => (
					<SelectableCard
						key={service.id}
						id={service.id}
						isSelected={selectedIds.includes(service.id)}
						onSelect={() => toggle(service.id)}
						isDisabled={isLoading}
					>
						<div className="flex items-start gap-3">
							<span aria-hidden="true" className="pt-0.5">
								{selectedIds.includes(service.id) ? '☑' : '☐'}
							</span>
							<div className="flex-1 min-w-0">
								<div className="flex items-start justify-between gap-2">
									<div>
										<h4 className="font-semibold text-default">{service.name}</h4>
										{service.category && <p className="text-xs text-tertiary">{service.category}</p>}
									</div>
									{service.isPopular && (
										<Badge color="success">
											<FormattedMessage id="booking.services.popular" />
										</Badge>
									)}
								</div>
								{service.description && <p className="mt-2 text-sm text-secondary">{service.description}</p>}
								<div className="mt-3 flex items-center justify-between">
									<span className="text-lg font-semibold text-default">
										{formatBookingPrice(service.priceEstimate.amount, intl.locale, service.priceEstimate.currency) ??
											t('booking.priceOnRequest')}
									</span>
									{service.laborHours !== undefined && (
										<span className="text-xs text-tertiary">
											<FormattedMessage
												id="booking.duration"
												values={{
													minutes: Math.round(service.laborHours * 60),
												}}
											/>
										</span>
									)}
								</div>
							</div>
						</div>
					</SelectableCard>
				))}
			</div>
			{selectedIds.length > 0 && (
				<div className="sticky bottom-0 bg-surface pt-4 pb-2 border-t border-default -mx-4 px-4">
					<div className="flex items-center justify-between">
						<div>
							<span className="text-sm text-secondary">
								<FormattedMessage id="booking.services.selected" values={{ count: selectedIds.length }} />
							</span>
							<span className="ml-2 font-semibold text-default">
								{selected.every((s) => s.priceEstimate.amount !== undefined)
									? formatBookingPrice(total, intl.locale, selected[0]?.priceEstimate.currency)
									: t('booking.priceOnRequest')}
							</span>
						</div>
						<Button color="primary" onClick={onContinue} disabled={isLoading}>
							<FormattedMessage id="booking.continue" />
						</Button>
					</div>
				</div>
			)}
		</div>
	);
}
