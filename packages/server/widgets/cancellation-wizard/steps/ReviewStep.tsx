import { useIntl } from 'react-intl';
import { Alert, Button } from '../../shared/components/ui/index.js';
import {
	formatCurrencyPrecise,
	formatDateLong,
	formatTime,
	getSchedulerFormatterOptions,
	getVehicleDisplayByVin,
} from '../../shared/utils/formatters.js';
import type { BootstrapVehicle, StandardAppointment } from '../types.js';

interface ReviewStepProps {
	appointment: StandardAppointment;
	vehicles: BootstrapVehicle[];
	onCancel: () => void;
	isCancelling: boolean;
	error: string | null;
}

export function ReviewStep({ appointment, vehicles, onCancel, isCancelling, error }: ReviewStepProps) {
	const intl = useIntl();
	const t = (key: string) => intl.formatMessage({ id: `appointment.${key}` });
	const rows = [
		{
			key: 'dateTime',
			value: intl.formatMessage(
				{ id: 'appointment.dateTimeValue' },
				{
					date: formatDateLong(appointment.appointmentDate, intl.locale),
					time: formatTime(appointment.appointmentTime, intl.locale),
				},
			),
		},
		{ key: 'dealer', value: appointment.dealerName ?? appointment.dealerId },
		{
			key: 'vehicle',
			value: getVehicleDisplayByVin(
				appointment.vin,
				vehicles.map((vehicle) => ({
					...vehicle,
					year: Number(vehicle.modelYear),
				})),
			),
		},
		{
			key: 'services',
			value:
				appointment.serviceOperations
					?.map((service) => service.serviceOperationsDescription ?? service.opCodeDescription ?? service.opCodeID)
					.join(', ') || t('serviceAppointment'),
		},
		...(appointment.transport?.name ? [{ key: 'transport', value: appointment.transport.name }] : []),
		...(appointment.estimatedTotal
			? [
					{
						key: 'estimatedTotal',
						value: formatCurrencyPrecise(appointment.estimatedTotal.value, {
							...getSchedulerFormatterOptions(intl.locale),
							currencyCode:
								appointment.estimatedTotal.currencyCode ?? getSchedulerFormatterOptions(intl.locale).currencyCode,
						}),
					},
				]
			: []),
	];
	return (
		<div className="space-y-6">
			<div>
				<h3 className="text-lg font-semibold">{t('reviewCancel')}</h3>
				<p className="text-sm text-secondary">{t('reviewCancelHelp')}</p>
			</div>
			<Alert color="warning" variant="soft" title={t('permanentTitle')} description={t('permanentHelp')} />
			{error && <Alert color="danger" variant="soft" title={t('cancelFailed')} description={t('cancelFailed')} />}
			<div className="space-y-4">
				{rows.map((row) => (
					<section key={row.key} className="p-4 rounded-xl border border-default bg-surface">
						<h4 className="text-sm font-semibold text-secondary mb-2">{t(row.key)}</h4>
						<p className="font-medium">{row.value}</p>
						{row.key === 'vehicle' && (
							<p className="text-sm text-secondary">
								{intl.formatMessage({ id: 'appointment.vinEnding' }, { vin: appointment.vin.slice(-6) })}
							</p>
						)}
					</section>
				))}
			</div>
			<Button color="danger" className="w-full" onClick={onCancel} disabled={isCancelling}>
				{t(isCancelling ? 'cancelling' : 'confirmCancel')}
			</Button>
		</div>
	);
}
