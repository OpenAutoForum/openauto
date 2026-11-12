import { FormattedMessage, useIntl } from 'react-intl';
import { Alert, Button, Textarea } from '../../shared/components/ui';
import { getMarket, isAppointmentFuture } from '../../shared/utils/formatters.js';
import { HelpButton } from '../components/HelpPanel.js';
import type { Customer, Dealer, Service, TransportOption, Vehicle } from '../types.js';
import { bookingTimezone, formatBookingDate, formatBookingPrice, formatBookingTime } from '../utils.js';

interface ReviewStepProps {
	customer: Customer | null;
	vehicle: Vehicle | null;
	dealer: Dealer | null;
	services: Service[];
	slot: { date: string; time: string } | null;
	transport: TransportOption | null;
	notes: string;
	onNotesChange: (notes: string) => void;
	onBook: () => void;
	onHelp: () => void;
	onEditStep: (step: 'vehicle' | 'dealer' | 'services' | 'timeSlot' | 'transport') => void;
	isBooking?: boolean;
	bookingError?: string | null;
}

export function ReviewStep({
	customer,
	vehicle,
	dealer,
	services,
	slot,
	transport,
	notes,
	onNotesChange,
	onBook,
	onHelp,
	onEditStep,
	isBooking,
	bookingError,
}: ReviewStepProps) {
	const intl = useIntl();
	const t = (id: string) => intl.formatMessage({ id });
	const timezone = bookingTimezone(dealer);
	const future = slot && isAppointmentFuture(slot.date, slot.time, timezone);
	const valid = customer && vehicle && dealer && services.length > 0 && future && transport;
	const total =
		services.reduce((sum, service) => sum + (service.priceEstimate.amount ?? 0), 0) + (transport?.estimatedCost ?? 0);
	const knownPrices = services.every((s) => s.priceEstimate.amount !== undefined);
	const section = (id: string) => t(`booking.review.${id}`);
	return (
		<div className="space-y-6">
			<div className="flex justify-between items-center">
				<div>
					<h3 className="text-lg font-semibold">{section('title')}</h3>
					<p className="text-sm text-secondary">{section('subtitle')}</p>
				</div>
				<HelpButton onClick={onHelp} />
			</div>
			{bookingError && (
				<Alert color="danger" variant="soft" title={t('booking.error.title')} description={t('booking.error.body')} />
			)}
			<div className="space-y-4">
				<SummarySection title={section('customer')} icon="👤">
					{customer ? (
						<>
							<p className="font-medium">
								{customer.firstName} {customer.lastName}
							</p>
							<p className="text-sm text-secondary">{customer.email}</p>
							{customer.phone && <p className="text-sm text-secondary">{customer.phone}</p>}
						</>
					) : (
						<p className="text-danger">{section('missingCustomer')}</p>
					)}
				</SummarySection>
				<SummarySection
					title={section('vehicle')}
					icon="🚗"
					onEdit={() => onEditStep('vehicle')}
					isDisabled={isBooking}
				>
					{vehicle ? (
						<p className="font-medium">
							{vehicle.year} {vehicle.make} {vehicle.model} {vehicle.trim}
						</p>
					) : (
						<p className="text-danger">{section('missingVehicle')}</p>
					)}
				</SummarySection>
				<SummarySection title={section('dealer')} icon="📍" onEdit={() => onEditStep('dealer')} isDisabled={isBooking}>
					{dealer ? (
						<>
							<p className="font-medium">{dealer.name}</p>
							<p className="text-sm text-secondary">
								{dealer.address.street}, {dealer.address.city}, {dealer.address.state}
							</p>
						</>
					) : (
						<p className="text-danger">{section('missingDealer')}</p>
					)}
				</SummarySection>
				<SummarySection
					title={section('services')}
					icon="🔧"
					onEdit={() => onEditStep('services')}
					isDisabled={isBooking}
				>
					{services.length ? (
						<div className="space-y-1">
							{services.map((service) => (
								<div key={service.id} className="flex justify-between items-center">
									<span>{service.name}</span>
									<span className="text-secondary">
										{formatBookingPrice(service.priceEstimate.amount, intl.locale, service.priceEstimate.currency) ??
											t('booking.priceOnRequest')}
									</span>
								</div>
							))}
						</div>
					) : (
						<p className="text-danger">{section('missingServices')}</p>
					)}
				</SummarySection>
				<SummarySection title={section('time')} icon="📅" onEdit={() => onEditStep('timeSlot')} isDisabled={isBooking}>
					{slot && future ? (
						<p className="font-medium">
							<FormattedMessage
								id="booking.review.dateTime"
								values={{
									date: formatBookingDate(slot.date, intl.locale, true),
									time: formatBookingTime(slot.time, intl.locale),
									timezone,
								}}
							/>
						</p>
					) : (
						<p className="text-danger">{section('missingTime')}</p>
					)}
				</SummarySection>
				<SummarySection
					title={section('transport')}
					icon="🚐"
					onEdit={() => onEditStep('transport')}
					isDisabled={isBooking}
				>
					{transport ? (
						<div className="flex justify-between items-center">
							<span className="font-medium">{transport.name}</span>
							<span className="text-secondary">
								{transport.estimatedCost === 0
									? t('booking.transport.free')
									: formatBookingPrice(transport.estimatedCost, intl.locale, transport.currency)}
							</span>
						</div>
					) : (
						<p className="text-danger">{section('missingTransport')}</p>
					)}
				</SummarySection>
				<div className="p-4 rounded-xl border border-default bg-surface">
					<h4 className="text-sm font-semibold text-secondary mb-2">{section('notes')}</h4>
					<Textarea
						value={notes}
						onChange={(e) => onNotesChange(e.target.value)}
						placeholder={section('notesPlaceholder')}
						aria-label={section('notes')}
						rows={2}
						disabled={isBooking}
					/>
				</div>
				<div className="p-4 rounded-xl bg-surface-secondary border border-default">
					<div className="flex justify-between items-center">
						<span className="font-semibold text-default">{section('total')}</span>
						<span className="text-xl font-bold text-default">
							{knownPrices ? formatBookingPrice(total, intl.locale) : t('booking.priceOnRequest')}
						</span>
					</div>
					<p className="text-xs text-secondary mt-1">{section('priceDisclaimer')}</p>
					{getMarket().country === 'BR' && <p className="text-xs text-secondary mt-2">{section('demoDisclaimer')}</p>}
				</div>
			</div>
			<Button color="primary" className="w-full" onClick={onBook} disabled={!valid || isBooking}>
				<FormattedMessage id={isBooking ? 'booking.review.booking' : 'booking.review.book'} />
			</Button>
		</div>
	);
}

function SummarySection({
	title,
	icon,
	onEdit,
	children,
	isDisabled,
}: {
	title: string;
	icon: string;
	onEdit?: () => void;
	children: React.ReactNode;
	isDisabled?: boolean;
}) {
	const intl = useIntl();
	return (
		<div className="p-4 rounded-xl border border-default bg-surface">
			<div className="flex justify-between items-start mb-2">
				<div className="flex items-center gap-2">
					<span aria-hidden="true">{icon}</span>
					<h4 className="text-sm font-semibold text-secondary">{title}</h4>
				</div>
				{onEdit && (
					<button
						type="button"
						onClick={onEdit}
						disabled={isDisabled}
						aria-label={intl.formatMessage({ id: 'booking.review.editSection' }, { section: title })}
						className="text-xs text-info hover:underline"
					>
						<FormattedMessage id="booking.review.edit" />
					</button>
				)}
			</div>
			<div className="text-default">{children}</div>
		</div>
	);
}
