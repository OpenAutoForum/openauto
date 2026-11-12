import { useIntl } from 'react-intl';
import { StepHeader } from '../../shared/components/index.js';
import { Alert, Button } from '../../shared/components/ui/index.js';
import { formatDateLong, formatTime, getVehicleDisplayByVin } from '../../shared/utils/formatters.js';
import {
	type Appointment,
	type EditedFields,
	getEffectiveValue,
	type Service,
	type TransportOption,
	type Vehicle,
} from '../types.js';
import { appointmentServiceLabel, resolveServiceNames, resolveTransportName } from '../utils/formatting.js';

interface ReviewChangesStepProps {
	appointment: Appointment;
	vehicles: Vehicle[];
	editedFields: EditedFields;
	onConfirm: () => void;
	onGoBack: () => void;
	isUpdating: boolean;
	error: string | null;
	availableServices?: Service[];
	availableTransportOptions?: TransportOption[];
}

export function ReviewChangesStep({
	appointment,
	vehicles,
	editedFields,
	onConfirm,
	onGoBack,
	isUpdating,
	error,
	availableServices = [],
	availableTransportOptions = [],
}: ReviewChangesStepProps) {
	const intl = useIntl();
	const t = (key: string) => intl.formatMessage({ id: `appointment.${key}` });
	const dateTime = (date: string, time: string) =>
		intl.formatMessage(
			{ id: 'appointment.dateTimeValue' },
			{
				date: formatDateLong(date, intl.locale),
				time: formatTime(time, intl.locale),
			},
		);
	const rows = [
		{
			key: 'vehicle',
			original: getVehicleDisplayByVin(appointment.vin, vehicles),
			current: getVehicleDisplayByVin(appointment.vin, vehicles),
			changed: false,
		},
		{
			key: 'dateTime',
			original: dateTime(appointment.appointmentDate, appointment.appointmentTime),
			current: dateTime(
				editedFields.appointmentDate ?? appointment.appointmentDate,
				editedFields.appointmentTime ?? appointment.appointmentTime,
			),
			changed: editedFields.appointmentDate !== undefined || editedFields.appointmentTime !== undefined,
		},
		{
			key: 'services',
			original: appointment.serviceOperations?.map(appointmentServiceLabel).join(', ') || t('none'),
			current:
				resolveServiceNames(
					getEffectiveValue('serviceOpCodeIDs', editedFields, appointment) ?? [],
					availableServices,
					appointment.serviceOperations ?? [],
				) || t('none'),
			changed: editedFields.serviceOpCodeIDs !== undefined,
		},
		{
			key: 'transport',
			original: appointment.transport?.name || t('none'),
			current:
				resolveTransportName(
					getEffectiveValue('transportCode', editedFields, appointment),
					availableTransportOptions,
					appointment.transport?.name,
				) || t('none'),
			changed: editedFields.transportCode !== undefined,
		},
		{
			key: 'comments',
			original: appointment.additionalComments || t('none'),
			current: (editedFields.additionalComments ?? appointment.additionalComments) || t('none'),
			changed: editedFields.additionalComments !== undefined,
		},
	];
	return (
		<div className="space-y-4">
			<StepHeader title={t('reviewChanges')} subtitle={t('reviewHelp')} />
			{error && <Alert color="danger" variant="soft" title={t('updateFailed')} description={t('updateFailed')} />}
			{rows.map((row) => (
				<div
					key={row.key}
					className={`p-4 rounded-xl border ${row.changed ? 'border-info bg-info-selected' : 'border-default bg-surface'}`}
				>
					<div className="flex items-center gap-2 mb-2">
						<h4 className="text-sm font-semibold text-secondary">{t(row.key)}</h4>
						{row.changed && <span className="text-xs text-info">{t('modified')}</span>}
					</div>
					{row.changed ? (
						<div className="space-y-2">
							<p className="text-sm text-secondary">
								<span>{t('before')} </span>
								<span className="line-through">{row.original}</span>
							</p>
							<p className="text-sm font-medium">
								<span>{t('after')} </span>
								{row.current}
							</p>
						</div>
					) : (
						<p>{row.current}</p>
					)}
				</div>
			))}
			<p className="p-4 rounded-xl bg-info-soft text-info">
				{intl.formatMessage({ id: 'appointment.pendingChanges' }, { count: rows.filter((row) => row.changed).length })}
			</p>
			<div className="flex gap-3 pt-2">
				<Button color="secondary" variant="soft" className="flex-1" onClick={onGoBack} disabled={isUpdating}>
					{t('back')}
				</Button>
				<Button color="primary" className="flex-1" onClick={onConfirm} disabled={isUpdating}>
					{t(isUpdating ? 'updating' : 'confirmUpdate')}
				</Button>
			</div>
		</div>
	);
}
