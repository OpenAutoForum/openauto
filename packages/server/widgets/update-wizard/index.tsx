import '../shared/main.css';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useIntl } from 'react-intl';
import { SelectAppointmentStep, StepIndicatorCompact } from '../shared/components/index.js';
import { Alert, Button, LoadingIndicator } from '../shared/components/ui/index.js';
import { IntlWrapper } from '../shared/i18n/IntlWrapper.js';
import { MCPAppProvider, useMCPAppContext, useToolResponseMetadata, WidgetShell } from '../shared/index.js';
import { loadCustomerAppointments } from '../shared/utils/customer-appointments.js';
import { addCalendarDays, dateInTimezone, getMarket, isAppointmentFuture } from '../shared/utils/formatters.js';
import { useGetServices, useGetTimeSlots, useGetTransportOptions, useUpdateAppointment } from './hooks/useToolCall.js';
import { useWizardState } from './hooks/useWizardState.js';
import { EditDetailsStep } from './steps/EditDetailsStep.js';
import { ReviewChangesStep } from './steps/ReviewChangesStep.js';
import {
	type Appointment,
	type EditingField,
	type Service,
	STEP_CONFIG,
	type TimeSlot,
	type TransportOption,
	type UpdateWizardBootstrap,
	WIZARD_STEPS,
} from './types.js';

export function toAppointmentStepShape(appointment: Appointment) {
	return {
		id: appointment.appointmentId,
		dealerId: appointment.dealerId,
		dealerName: appointment.dealerName,
		appointmentDate: appointment.appointmentDate,
		appointmentTime: appointment.appointmentTime,
		appointmentTimezone: appointment.appointmentTimezone,
		vin: appointment.vin,
		services: (appointment.serviceOperations ?? []).map((operation) => ({
			id: operation.opCodeID,
			description: operation.serviceOperationsDescription || operation.opCodeDescription || operation.opCodeID,
		})),
	};
}

export function UpdateWizard() {
	const intl = useIntl();
	const t = (key: string) => intl.formatMessage({ id: `appointment.${key}` });
	useEffect(() => {
		document.title = intl.formatMessage({ id: 'appointment.editTitle' });
		document.documentElement.lang = intl.locale;
	}, [intl]);
	const bootstrap = useToolResponseMetadata<UpdateWizardBootstrap & { viewUUID?: string }>();
	const mcp = useMCPAppContext();
	const wizard = useWizardState(bootstrap?.viewUUID);
	const { state } = wizard;
	const getServices = useGetServices();
	const getSlots = useGetTimeSlots();
	const getTransport = useGetTransportOptions();
	const update = useUpdateAppointment();
	const [appointments, setAppointments] = useState<Appointment[]>([]);
	const [loaded, setLoaded] = useState(false);
	const [services, setServices] = useState<Service[]>([]);
	const [slots, setSlots] = useState<TimeSlot[]>([]);
	const [transport, setTransport] = useState<TransportOption[]>([]);
	const [loadingEditor, setLoadingEditor] = useState<EditingField>(null);
	const [optionsError, setOptionsError] = useState(false);
	const [loadAttempt, setLoadAttempt] = useState(0);
	const stepConfig = Object.fromEntries(
		Object.entries(STEP_CONFIG).map(([key, value]) => [
			key,
			{ ...value, label: intl.formatMessage({ id: value.label }) },
		]),
	) as typeof STEP_CONFIG;

	// biome-ignore lint/correctness/useExhaustiveDependencies: bootstrap/app identity or explicit retry controls loading; callbacks are unstable.
	useEffect(() => {
		if (!bootstrap || !mcp?.app) return;
		let cancelled = false;
		wizard.setLoading(true);
		wizard.setError(null);
		setLoaded(false);
		setAppointments([]);
		loadCustomerAppointments(
			mcp.app,
			bootstrap.vehicles.map((vehicle) => vehicle.vin),
			bootstrap.dealers,
		)
			.then((result) => {
				if (!cancelled) setAppointments(result);
			})
			.catch(() => {
				if (!cancelled) wizard.setError('appointment.loadFailed');
			})
			.finally(() => {
				if (!cancelled) {
					setLoaded(true);
					wizard.setLoading(false);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [bootstrap, mcp?.app, loadAttempt]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: appointment identity deliberately resets editor caches.
	useEffect(() => {
		setServices([]);
		setSlots([]);
		setTransport([]);
		setOptionsError(false);
	}, [state.selectedAppointmentId]);

	async function edit(field: EditingField) {
		if (!state.originalAppointment || !state.selectedDealerId) return;
		wizard.startEditing(field);
		setOptionsError(false);
		setLoadingEditor(field);
		const dealerId = state.selectedDealerId;
		const vin = state.originalAppointment.vin;
		try {
			if (field === 'services') {
				const result = await getServices.execute({ dealerId, vin });
				setServices(result?.services ?? []);
				setOptionsError(!result);
			} else if (field === 'dateTime') {
				const startDate = dateInTimezone(
					new Date(),
					state.originalAppointment.appointmentTimezone ?? getMarket().timezone,
				);
				const result = await getSlots.execute({
					dealerId,
					startDate,
					endDate: addCalendarDays(startDate, 14),
				});
				setSlots(result?.slots ?? []);
				setOptionsError(!result);
			} else if (field === 'transport') {
				const opCodeIDs =
					state.editedFields.serviceOpCodeIDs ??
					state.originalAppointment.serviceOperations?.map((operation) => operation.opCodeID) ??
					[];
				if (opCodeIDs.length === 0) {
					setTransport([]);
					setOptionsError(true);
				} else {
					const result = await getTransport.execute({
						dealerId,
						vin,
						opCodeIDs,
					});
					setTransport(result?.options ?? []);
					setOptionsError(!result);
				}
			}
		} finally {
			setLoadingEditor(null);
		}
	}

	async function send(marker: string, key: string, values: Record<string, string> = {}) {
		await mcp?.app?.sendMessage({
			role: 'user',
			content: [
				{
					type: 'text',
					text: `${marker} ${intl.formatMessage({ id: `appointment.${key}` }, values)} ${intl.formatMessage({ id: 'appointment.localeInstruction' }, { locale: intl.locale })}`,
				},
			],
		});
	}

	async function confirm() {
		if (!state.originalAppointment || !state.selectedDealerId || state.isUpdating) return;
		wizard.setUpdating(true);
		wizard.setError(null);
		const fields = state.editedFields;
		if (
			!isAppointmentFuture(
				fields.appointmentDate ?? state.originalAppointment.appointmentDate,
				fields.appointmentTime ?? state.originalAppointment.appointmentTime,
				state.originalAppointment.appointmentTimezone ?? getMarket().timezone,
			)
		) {
			wizard.setError('appointment.updateFailed');
			return;
		}
		const result = await update.execute({
			appointmentId: state.originalAppointment.appointmentId,
			dealerId: state.selectedDealerId,
			updates: {
				...(fields.appointmentDate !== undefined ? { appointmentDate: fields.appointmentDate } : {}),
				...(fields.appointmentTime !== undefined ? { appointmentTime: fields.appointmentTime } : {}),
				...(fields.serviceOpCodeIDs !== undefined
					? {
							serviceOperations: fields.serviceOpCodeIDs.map((opCodeID) => ({
								opCodeID,
							})),
						}
					: {}),
				...(fields.transportCode !== undefined ? { transport: { code: fields.transportCode } } : {}),
				...(fields.additionalComments !== undefined ? { additionalComments: fields.additionalComments } : {}),
			},
		});
		if (!result?.success) {
			wizard.setError('appointment.updateFailed');
			return;
		}
		wizard.markComplete();
		try {
			await send('[UPDATE COMPLETE]', 'eventUpdated', {
				id: state.originalAppointment.appointmentId,
			});
		} catch (error) {
			console.warn('[UPDATE COMPLETE] notification failed', error);
		}
	}

	if (!bootstrap)
		return (
			<WidgetShell className="p-8">
				<div aria-live="polite">
					<LoadingIndicator size="32" />
					{t('loadingUpdate')}
				</div>
			</WidgetShell>
		);
	if (state.currentStep === 'success')
		return (
			<WidgetShell className="p-4 text-center space-y-4">
				<h2 className="text-xl font-bold">{t('updated')}</h2>
				<p>{t('updatedHelp')}</p>
				<Button onClick={() => send('[UPDATE WIZARD]', 'eventBookNew')}>{t('bookNew')}</Button>
				<Button
					onClick={() => {
						wizard.startOver();
						setLoadAttempt((value) => value + 1);
						setAppointments([]);
						setLoaded(false);
					}}
				>
					{t('updateAnother')}
				</Button>
			</WidgetShell>
		);
	return (
		<WidgetShell className="p-4 min-h-100 relative">
			<StepIndicatorCompact steps={WIZARD_STEPS} stepConfig={stepConfig} currentStep={state.currentStep} />
			<div className="flex justify-between mb-4">
				{wizard.canGoBack && (
					<Button variant="soft" disabled={state.isUpdating} onClick={wizard.goBack}>
						{t('back')}
					</Button>
				)}
				<Button
					variant="soft"
					onClick={() =>
						send('[UPDATE WIZARD HELP]', 'eventHelp', {
							step: stepConfig[state.currentStep].label,
						})
					}
				>
					{t('help')}
				</Button>
			</div>
			{state.error && state.currentStep !== 'reviewChanges' && (
				<>
					<Alert color="danger" title={t('loadFailed')} description={t('loadFailed')} />
					<Button onClick={() => setLoadAttempt((value) => value + 1)} disabled={state.isLoading}>
						{t('retry')}
					</Button>
				</>
			)}
			{optionsError && state.editingField && (
				<Alert color="danger" title={t('optionsFailed')} description={t('optionsFailed')} />
			)}
			{state.isLoading && (
				<div aria-live="polite" className="flex items-center gap-2">
					<LoadingIndicator size="24" />
					{t('loadingAppointments')}
				</div>
			)}
			{state.currentStep === 'selectAppointment' && !state.error && (
				<SelectAppointmentStep
					appointments={appointments.map(toAppointmentStepShape)}
					vehicles={bootstrap.vehicles}
					selectedAppointmentId={state.selectedAppointmentId}
					onSelect={(id) => {
						const appointment = appointments.find((item) => item.appointmentId === id);
						if (appointment) wizard.selectAppointment(appointment);
					}}
					isLoading={state.isLoading}
					appointmentsLoaded={loaded}
					title={t('selectAppointment')}
					subtitle={t('selectUpdateHelp')}
					emptyTitle={t('emptyTitle')}
					emptyMessage={t('emptyHelp')}
				/>
			)}
			{state.currentStep === 'editDetails' && state.originalAppointment && (
				<EditDetailsStep
					appointment={state.originalAppointment}
					vehicles={bootstrap.vehicles}
					editedFields={state.editedFields}
					editingField={state.editingField}
					onStartEditing={edit}
					onCancelEditing={wizard.cancelEditing}
					onSetDateTime={wizard.setDateTime}
					onSetServices={wizard.setServices}
					onSetTransport={wizard.setTransport}
					onSetComments={wizard.setComments}
					onGoToReview={wizard.goToReview}
					availableServices={services}
					availableTimeSlots={slots}
					availableTransportOptions={transport}
					isLoadingServices={loadingEditor === 'services'}
					isLoadingTimeSlots={loadingEditor === 'dateTime'}
					isLoadingTransport={loadingEditor === 'transport'}
				/>
			)}
			{state.currentStep === 'reviewChanges' && state.originalAppointment && (
				<ReviewChangesStep
					appointment={state.originalAppointment}
					vehicles={bootstrap.vehicles}
					editedFields={state.editedFields}
					onConfirm={confirm}
					onGoBack={wizard.goBack}
					isUpdating={state.isUpdating}
					error={state.error}
					availableServices={services}
					availableTransportOptions={transport}
				/>
			)}
		</WidgetShell>
	);
}

const rootElement = document.getElementById('root');
if (rootElement)
	createRoot(rootElement).render(
		<StrictMode>
			<MCPAppProvider name="update-wizard">
				<IntlWrapper>
					<UpdateWizard />
				</IntlWrapper>
			</MCPAppProvider>
		</StrictMode>,
	);
