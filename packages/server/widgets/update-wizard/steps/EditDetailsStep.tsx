import { type ReactNode, useState } from 'react';
import { useIntl } from 'react-intl';
import { SelectableCard, StepHeader } from '../../shared/components/index.js';
import { Button, LoadingIndicator } from '../../shared/components/ui/index.js';
import {
	formatCurrencyPrecise,
	formatDate,
	formatDateLong,
	formatTime,
	getMarket,
	getSchedulerFormatterOptions,
	getVehicleDisplayByVin,
	isAppointmentFuture,
} from '../../shared/utils/formatters.js';
import {
	type Appointment,
	type EditedFields,
	type EditingField,
	getEffectiveValue,
	hasChanges,
	type Service,
	type TimeSlot,
	type TransportOption,
	type Vehicle,
} from '../types.js';
import {
	appointmentServiceLabel,
	resolveServiceNames,
	resolveTransportName,
	serviceLabel,
} from '../utils/formatting.js';

interface EditDetailsStepProps {
	appointment: Appointment;
	vehicles: Vehicle[];
	editedFields: EditedFields;
	editingField: EditingField;
	onStartEditing: (field: EditingField) => void;
	onCancelEditing: () => void;
	onSetDateTime: (date: string, time: string) => void;
	onSetServices: (serviceOpCodeIDs: string[]) => void;
	onSetTransport: (transportCode: string) => void;
	onSetComments: (comments: string) => void;
	onGoToReview: () => void;
	availableServices: Service[];
	availableTimeSlots: TimeSlot[];
	availableTransportOptions: TransportOption[];
	isLoadingServices: boolean;
	isLoadingTimeSlots: boolean;
	isLoadingTransport: boolean;
}

export function EditDetailsStep(props: EditDetailsStepProps) {
	const intl = useIntl();
	const t = (key: string) => intl.formatMessage({ id: `appointment.${key}` });
	const { appointment, vehicles, editedFields, editingField } = props;
	const date = getEffectiveValue('appointmentDate', editedFields, appointment) ?? appointment.appointmentDate;
	const time = getEffectiveValue('appointmentTime', editedFields, appointment) ?? appointment.appointmentTime;
	const services = getEffectiveValue('serviceOpCodeIDs', editedFields, appointment) ?? [];
	const transport = getEffectiveValue('transportCode', editedFields, appointment);
	const comments = getEffectiveValue('additionalComments', editedFields, appointment) ?? '';
	return (
		<div className="space-y-4">
			<StepHeader title={t('editTitle')} subtitle={t('editHelp')} />
			<FieldRow label={t('vehicle')} icon="🚗" value={getVehicleDisplayByVin(appointment.vin, vehicles)} />
			{editingField === 'dateTime' ? (
				<DateTimeEditor
					slots={props.availableTimeSlots}
					isLoading={props.isLoadingTimeSlots}
					timezone={appointment.appointmentTimezone ?? getMarket().timezone}
					onSave={props.onSetDateTime}
					onCancel={props.onCancelEditing}
				/>
			) : (
				<FieldRow
					label={t('dateTime')}
					icon="📅"
					value={intl.formatMessage(
						{ id: 'appointment.dateTimeValue' },
						{
							date: formatDateLong(date, intl.locale),
							time: formatTime(time, intl.locale),
						},
					)}
					isModified={editedFields.appointmentDate !== undefined || editedFields.appointmentTime !== undefined}
					onEdit={() => props.onStartEditing('dateTime')}
				/>
			)}
			{editingField === 'services' ? (
				<ServicesEditor
					services={props.availableServices}
					isLoading={props.isLoadingServices}
					currentIds={services}
					onSave={props.onSetServices}
					onCancel={props.onCancelEditing}
				/>
			) : (
				<FieldRow
					label={t('services')}
					icon="🔧"
					value={
						(editedFields.serviceOpCodeIDs !== undefined
							? resolveServiceNames(services, props.availableServices, appointment.serviceOperations ?? [])
							: appointment.serviceOperations?.map(appointmentServiceLabel).join(', ')) || t('noServices')
					}
					isModified={editedFields.serviceOpCodeIDs !== undefined}
					onEdit={() => props.onStartEditing('services')}
				/>
			)}
			{editingField === 'transport' ? (
				<TransportEditor
					options={props.availableTransportOptions}
					isLoading={props.isLoadingTransport}
					currentCode={transport}
					onSave={props.onSetTransport}
					onCancel={props.onCancelEditing}
				/>
			) : (
				<FieldRow
					label={t('transport')}
					icon="🚐"
					value={
						resolveTransportName(transport, props.availableTransportOptions, appointment.transport?.name) ||
						t('noTransport')
					}
					isModified={editedFields.transportCode !== undefined}
					onEdit={() => props.onStartEditing('transport')}
				/>
			)}
			{editingField === 'comments' ? (
				<CommentsEditor currentComments={comments} onSave={props.onSetComments} onCancel={props.onCancelEditing} />
			) : (
				<FieldRow
					label={t('comments')}
					icon="💬"
					value={comments || t('noComments')}
					isModified={editedFields.additionalComments !== undefined}
					onEdit={() => props.onStartEditing('comments')}
				/>
			)}
			<Button
				color="primary"
				className="w-full"
				onClick={props.onGoToReview}
				disabled={!hasChanges(editedFields) || editingField !== null}
			>
				{t(hasChanges(editedFields) ? 'reviewChanges' : 'makeChanges')}
			</Button>
		</div>
	);
}

function FieldRow({
	label,
	icon,
	value,
	isModified,
	onEdit,
}: {
	label: string;
	icon: string;
	value: string;
	isModified?: boolean;
	onEdit?: () => void;
}) {
	const intl = useIntl();
	return (
		<div className="p-4 rounded-xl border border-default bg-surface">
			<div className="flex items-start justify-between gap-4">
				<div className="flex-1 min-w-0">
					<div className="flex items-center gap-2 mb-1">
						<span aria-hidden="true">{icon}</span>
						<span className="text-sm font-semibold text-secondary">{label}</span>
						{isModified && (
							<span className="text-xs bg-info-soft text-info px-2 py-0.5 rounded-full">
								{intl.formatMessage({ id: 'appointment.modified' })}
							</span>
						)}
					</div>
					<p className="text-default">{value}</p>
				</div>
				{onEdit && (
					<Button
						color="secondary"
						variant="soft"
						size="sm"
						onClick={onEdit}
						aria-label={intl.formatMessage({ id: 'appointment.changeField' }, { field: label })}
					>
						{intl.formatMessage({ id: 'appointment.change' })}
					</Button>
				)}
			</div>
		</div>
	);
}

export function DateTimeEditor({
	slots,
	isLoading,
	timezone,
	onSave,
	onCancel,
}: {
	slots: TimeSlot[];
	isLoading: boolean;
	timezone: string;
	onSave: (date: string, time: string) => void;
	onCancel: () => void;
}) {
	const intl = useIntl();
	const [selectedDate, setSelectedDate] = useState<string | null>(null);
	const [selectedTime, setSelectedTime] = useState<string | null>(null);
	const available = slots.filter((slot) => slot.isAvailable && isAppointmentFuture(slot.date, slot.time, timezone));
	const dates = [...new Set(available.map((slot) => slot.date.split('T')[0]))].sort();
	const date = selectedDate ?? dates[0];
	const times = available.filter((slot) => slot.date.split('T')[0] === date);
	const valid = !!date && !!selectedTime && times.some((slot) => slot.time === selectedTime);
	return (
		<EditorPanel title={intl.formatMessage({ id: 'appointment.selectDateTime' })} isLoading={isLoading}>
			{!isLoading && (
				<>
					{available.length === 0 && (
						<p className="text-secondary py-4">{intl.formatMessage({ id: 'appointment.noSlots' })}</p>
					)}
					<fieldset className="flex flex-wrap gap-2 mb-4" aria-label={intl.formatMessage({ id: 'appointment.date' })}>
						{dates.map((day) => (
							<button
								key={day}
								type="button"
								aria-pressed={date === day}
								className={`px-3 py-2 rounded-lg border ${date === day ? 'bg-info text-inverse' : 'border-default'}`}
								onClick={() => {
									setSelectedDate(day);
									setSelectedTime(null);
								}}
							>
								{formatDate(day, intl.locale, {
									weekday: 'short',
									month: 'short',
									day: 'numeric',
								})}
							</button>
						))}
					</fieldset>
					<fieldset className="grid grid-cols-3 gap-2 mb-4" aria-label={intl.formatMessage({ id: 'appointment.time' })}>
						{times.map((slot) => (
							<button
								key={`${slot.date}-${slot.time}`}
								type="button"
								aria-pressed={selectedTime === slot.time}
								className={`px-3 py-2 rounded-lg border ${selectedTime === slot.time ? 'bg-info text-inverse' : 'border-default'}`}
								onClick={() => setSelectedTime(slot.time)}
							>
								{formatTime(slot.time, intl.locale)}
							</button>
						))}
					</fieldset>
				</>
			)}
			<EditorActions
				onCancel={onCancel}
				disabled={!valid || isLoading}
				onSave={() => {
					if (valid) onSave(date, selectedTime as string);
				}}
			/>
		</EditorPanel>
	);
}

function ServicesEditor({
	services,
	isLoading,
	currentIds,
	onSave,
	onCancel,
}: {
	services: Service[];
	isLoading: boolean;
	currentIds: string[];
	onSave: (ids: string[]) => void;
	onCancel: () => void;
}) {
	const intl = useIntl();
	const [selected, setSelected] = useState(currentIds);
	return (
		<EditorPanel title={intl.formatMessage({ id: 'appointment.selectServices' })} isLoading={isLoading}>
			{!isLoading && (
				<div className="space-y-2 mb-4 max-h-64 overflow-y-auto">
					{services.length === 0 && <p>{intl.formatMessage({ id: 'appointment.noServices' })}</p>}
					{services.map((service) => (
						<SelectableCard
							key={service.opCodeID}
							id={service.opCodeID}
							isSelected={selected.includes(service.opCodeID)}
							onSelect={() =>
								setSelected((prev) =>
									prev.includes(service.opCodeID)
										? prev.filter((id) => id !== service.opCodeID)
										: [...prev, service.opCodeID],
								)
							}
						>
							<div className="flex justify-between gap-2">
								<p>{serviceLabel(service)}</p>
								{service.price !== undefined && (
									<span>{formatCurrencyPrecise(service.price, getSchedulerFormatterOptions(intl.locale))}</span>
								)}
							</div>
						</SelectableCard>
					))}
				</div>
			)}
			<EditorActions
				onCancel={onCancel}
				disabled={selected.length === 0 || isLoading}
				onSave={() => onSave(selected)}
				saveLabel={intl.formatMessage({ id: 'appointment.saveCount' }, { count: selected.length })}
			/>
		</EditorPanel>
	);
}

function TransportEditor({
	options,
	isLoading,
	currentCode,
	onSave,
	onCancel,
}: {
	options: TransportOption[];
	isLoading: boolean;
	currentCode?: string;
	onSave: (code: string) => void;
	onCancel: () => void;
}) {
	const intl = useIntl();
	const [selected, setSelected] = useState(currentCode);
	const available = options.filter((option) => option.enabled !== false);
	return (
		<EditorPanel title={intl.formatMessage({ id: 'appointment.selectTransport' })} isLoading={isLoading}>
			{!isLoading && (
				<div className="space-y-2 mb-4">
					{available.length === 0 && <p>{intl.formatMessage({ id: 'appointment.noTransport' })}</p>}
					{available.map((option) => (
						<SelectableCard
							key={option.code}
							id={option.code}
							isSelected={selected === option.code}
							onSelect={() => setSelected(option.code)}
						>
							<p>{option.name}</p>
							{option.comments && <p className="text-sm text-secondary">{option.comments}</p>}
						</SelectableCard>
					))}
				</div>
			)}
			<EditorActions
				onCancel={onCancel}
				disabled={isLoading || !available.some((option) => option.code === selected)}
				onSave={() => {
					if (selected) onSave(selected);
				}}
			/>
		</EditorPanel>
	);
}

function CommentsEditor({
	currentComments,
	onSave,
	onCancel,
}: {
	currentComments: string;
	onSave: (comments: string) => void;
	onCancel: () => void;
}) {
	const intl = useIntl();
	const [text, setText] = useState(currentComments);
	return (
		<EditorPanel title={intl.formatMessage({ id: 'appointment.additionalComments' })}>
			<textarea
				value={text}
				onChange={(event) => setText(event.target.value)}
				aria-label={intl.formatMessage({
					id: 'appointment.additionalComments',
				})}
				placeholder={intl.formatMessage({
					id: 'appointment.commentsPlaceholder',
				})}
				className="w-full p-3 rounded-lg border border-default bg-surface text-default resize-none"
				rows={4}
			/>
			<EditorActions onCancel={onCancel} onSave={() => onSave(text)} />
		</EditorPanel>
	);
}

function EditorPanel({ title, children, isLoading }: { title: string; children: ReactNode; isLoading?: boolean }) {
	const intl = useIntl();
	return (
		<div className="p-4 rounded-xl border-2 border-info-strong bg-surface" aria-busy={isLoading}>
			<h4 className="text-sm font-semibold text-info mb-3">{title}</h4>
			{isLoading && (
				<div aria-live="polite" className="flex items-center gap-2 py-4">
					<LoadingIndicator size="24" />
					{intl.formatMessage({ id: 'appointment.loading' })}
				</div>
			)}
			{children}
		</div>
	);
}

function EditorActions({
	onCancel,
	onSave,
	disabled,
	saveLabel,
}: {
	onCancel: () => void;
	onSave: () => void;
	disabled?: boolean;
	saveLabel?: string;
}) {
	const intl = useIntl();
	return (
		<div className="flex gap-2 justify-end mt-4">
			<Button color="secondary" variant="soft" onClick={onCancel}>
				{intl.formatMessage({ id: 'appointment.cancel' })}
			</Button>
			<Button color="primary" disabled={disabled} onClick={onSave}>
				{saveLabel ?? intl.formatMessage({ id: 'appointment.save' })}
			</Button>
		</div>
	);
}
