import { useIntl } from 'react-intl';
import { useLocale } from '../hooks/use-display-mode';
import messages from '../i18n/shared-scheduler-messages';
import { formatDate, formatTime, getMarket, getVehicleDisplayByVin } from '../utils/formatters';
import { SelectableCard, SelectedCheckmark } from './SelectableCard';
import { EmptyState } from './StepStates';

export interface AppointmentStepVehicle {
	vin: string;
	year: number;
	make: string;
	model: string;
	color?: string;
}

export interface AppointmentStepService {
	id: string;
	description: string;
}

export interface AppointmentStepAppointment {
	id: string;
	dealerId: string;
	dealerName?: string;
	appointmentDate: string;
	appointmentTime: string;
	vin: string;
	services: AppointmentStepService[];
}

interface SelectAppointmentStepProps {
	appointments: AppointmentStepAppointment[];
	vehicles: AppointmentStepVehicle[];
	selectedAppointmentId: string | null;
	onSelect: (appointmentId: string) => void;
	isLoading: boolean;
	appointmentsLoaded: boolean;
	title?: string;
	subtitle?: string;
	emptyIcon?: string;
	emptyTitle?: string;
	emptyMessage?: string;
}

export function SelectAppointmentStep({
	appointments,
	vehicles,
	selectedAppointmentId,
	onSelect,
	isLoading,
	appointmentsLoaded,
	title,
	subtitle,
	emptyIcon = '📅',
	emptyTitle,
	emptyMessage,
}: SelectAppointmentStepProps) {
	const locale = useLocale();
	const intl = useIntl();
	const message = (id: string) => intl.formatMessage({ id, defaultMessage: messages['en-US'][id] });

	if (!appointmentsLoaded || isLoading) {
		return null;
	}

	if (appointments.length === 0) {
		return (
			<EmptyState
				icon={emptyIcon}
				title={emptyTitle ?? message('scheduler.appointment.emptyTitle')}
				message={emptyMessage ?? message('scheduler.appointment.emptyMessage')}
			/>
		);
	}

	return (
		<div className="space-y-4">
			<div>
				<h3 className="text-lg font-semibold">{title ?? message('scheduler.appointment.title')}</h3>
				<p className="text-sm text-secondary">{subtitle ?? message('scheduler.appointment.subtitle')}</p>
			</div>
			<div className="grid gap-3">
				{appointments.map((appointment) => {
					const isSelected = selectedAppointmentId === appointment.id;
					const serviceNames = appointment.services.map((service) => service.description).join(', ');
					const dateTimeDisplay = intl.formatMessage(
						{
							id: 'scheduler.appointment.dateTime',
							defaultMessage: messages['en-US']['scheduler.appointment.dateTime'],
						},
						{
							date: formatDate(appointment.appointmentDate, locale),
							time: formatTime(appointment.appointmentTime, locale, getMarket()),
						},
					);
					const vehicleDisplay = vehicles.some((vehicle) => vehicle.vin === appointment.vin)
						? getVehicleDisplayByVin(appointment.vin, vehicles)
						: intl.formatMessage(
								{
									id: 'scheduler.vehicle.vin',
									defaultMessage: messages['en-US']['scheduler.vehicle.vin'],
								},
								{ suffix: appointment.vin.slice(-6) },
							);

					return (
						<SelectableCard
							key={appointment.id}
							id={appointment.id}
							isSelected={isSelected}
							onSelect={() => onSelect(appointment.id)}
							isDisabled={isLoading}
						>
							<div className="flex items-start justify-between gap-2">
								<div className="flex-1 min-w-0">
									<h4 className="font-semibold text-default">
										{serviceNames || message('scheduler.appointment.service')}
									</h4>
									<div className="flex items-center gap-2 text-sm text-secondary mt-2">
										<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
											<title>{message('scheduler.date')}</title>
											<path
												strokeLinecap="round"
												strokeLinejoin="round"
												strokeWidth={2}
												d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
											/>
										</svg>
										<span>{dateTimeDisplay}</span>
									</div>
									{appointment.dealerName && (
										<div className="flex items-center gap-2 text-sm text-secondary mt-1">
											<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
												<title>{message('scheduler.location')}</title>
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
											<span>{appointment.dealerName}</span>
										</div>
									)}
									<div className="flex items-center gap-2 text-sm text-secondary mt-1">
										<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
											<title>{message('scheduler.vehicle')}</title>
											<path
												strokeLinecap="round"
												strokeLinejoin="round"
												strokeWidth={2}
												d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z"
											/>
											<path
												strokeLinecap="round"
												strokeLinejoin="round"
												strokeWidth={2}
												d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0"
											/>
										</svg>
										<span>{vehicleDisplay}</span>
									</div>
								</div>
								{isSelected && (
									<div className="shrink-0">
										<SelectedCheckmark />
									</div>
								)}
							</div>
						</SelectableCard>
					);
				})}
			</div>
		</div>
	);
}
