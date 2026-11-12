import '../shared/main.css';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useIntl } from 'react-intl';
import { SelectAppointmentStep, StepIndicatorCompact, WidgetShell } from '../shared/components/index.js';
import { Alert, Button, LoadingIndicator } from '../shared/components/ui/index.js';
import { MCPAppProvider, useMCPAppContext, useToolResponseMetadata } from '../shared/hooks/index.js';
import { IntlWrapper } from '../shared/i18n/IntlWrapper.js';
import { loadCustomerAppointments } from '../shared/utils/customer-appointments.js';
import { getMarket, isAppointmentFuture } from '../shared/utils/formatters.js';
import { useWizardState } from './hooks/useWizardState.js';
import { ReviewStep } from './steps/ReviewStep.js';
import {
	type BootstrapDealer,
	type BootstrapVehicle,
	type CancellationWizardBootstrap,
	type CancelResult,
	STEP_CONFIG,
	type StandardAppointment,
	WIZARD_STEPS,
} from './types.js';

export function toSharedDealer(dealer: BootstrapDealer) {
	return {
		id: dealer.dealerId,
		name: dealer.dealerName,
		address: {
			street: dealer.street ?? '',
			city: dealer.city ?? '',
			state: dealer.state ?? '',
			zipCode: dealer.zip ?? '',
		},
		phone: dealer.contactDetails ?? '',
		distance: dealer.distance,
		timezone: dealer.timezone,
	};
}

export function toSharedVehicle(vehicle: BootstrapVehicle) {
	return {
		vin: vehicle.vin,
		year: Number(vehicle.modelYear),
		make: vehicle.make,
		model: vehicle.model,
		color: vehicle.color,
		odometer: vehicle.odometer,
		odometerUnit: vehicle.odometerUnit,
	};
}

export function toSharedAppointment(appointment: StandardAppointment) {
	return {
		id: appointment.appointmentId,
		dealerId: appointment.dealerId,
		dealerName: appointment.dealerName,
		appointmentDate: appointment.appointmentDate,
		appointmentTime: appointment.appointmentTime,
		appointmentTimezone: appointment.appointmentTimezone,
		vin: appointment.vin,
		services:
			appointment.serviceOperations?.map((service) => ({
				id: service.opCodeID,
				description: service.serviceOperationsDescription ?? service.opCodeDescription ?? service.opCodeID,
			})) ?? [],
	};
}

export function CancellationWizard() {
	const intl = useIntl();
	const t = (key: string) => intl.formatMessage({ id: `appointment.${key}` });
	useEffect(() => {
		document.title = intl.formatMessage({ id: 'appointment.reviewCancel' });
		document.documentElement.lang = intl.locale;
	}, [intl]);
	const bootstrap = useToolResponseMetadata<CancellationWizardBootstrap>();
	const mcp = useMCPAppContext();
	const wizard = useWizardState(bootstrap?.viewUUID);
	const { state } = wizard;
	const [appointments, setAppointments] = useState<StandardAppointment[]>([]);
	const [loaded, setLoaded] = useState(false);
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
		setLoaded(false);
		setAppointments([]);
		wizard.setError(null);
		loadCustomerAppointments(
			mcp.app,
			bootstrap.vehicles.map((vehicle) => vehicle.vin),
			bootstrap.dealers.map(toSharedDealer),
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

	const selected = appointments.find((appointment) => appointment.appointmentId === state.selectedAppointmentId);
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
	async function cancel() {
		if (!selected || !mcp?.app || state.isCancelling) return;
		wizard.setCancelling(true);
		wizard.setError(null);
		if (
			!isAppointmentFuture(
				selected.appointmentDate,
				selected.appointmentTime,
				selected.appointmentTimezone ?? getMarket().timezone,
			)
		) {
			wizard.setError('appointment.cancelFailed');
			return;
		}
		try {
			const result = await mcp.app.callServerTool({
				name: 'cancel_appointment',
				arguments: {
					appointmentId: selected.appointmentId,
					dealerId: selected.dealerId,
					vin: selected.vin,
				},
			});
			const envelope = result as {
				isError?: boolean;
				structuredContent?: CancelResult;
			};
			if (envelope.isError || !envelope.structuredContent?.success) {
				wizard.setError('appointment.cancelFailed');
				return;
			}
			wizard.cancelSuccess();
			try {
				await send('[CANCELLATION COMPLETE]', 'eventCancelled', {
					id: selected.appointmentId,
				});
			} catch (error) {
				console.warn('[CANCELLATION COMPLETE] notification failed', error);
			}
		} catch {
			wizard.setError('appointment.cancelFailed');
		} finally {
			wizard.setCancelling(false);
		}
	}

	if (!bootstrap)
		return (
			<WidgetShell className="p-8">
				<div aria-live="polite">
					<LoadingIndicator size="32" />
					{t('loadingCancellation')}
				</div>
			</WidgetShell>
		);
	if (state.currentStep === 'success')
		return (
			<WidgetShell className="p-4 text-center space-y-4">
				<h2 className="text-xl font-bold">{t('cancelled')}</h2>
				<p>{t('cancelledHelp')}</p>
				<Button onClick={() => send('[CANCELLATION WIZARD]', 'eventBookNew')}>{t('bookNew')}</Button>
				<Button
					onClick={() => {
						wizard.startOver();
						setLoadAttempt((value) => value + 1);
						setAppointments([]);
						setLoaded(false);
					}}
				>
					{t('cancelAnother')}
				</Button>
			</WidgetShell>
		);
	return (
		<WidgetShell className="p-4 min-h-100 relative">
			<StepIndicatorCompact
				steps={WIZARD_STEPS}
				stepConfig={stepConfig}
				currentStep={state.currentStep}
				excludeSteps={['success']}
			/>
			<div className="flex justify-between mb-4">
				{wizard.canGoBack && (
					<Button variant="soft" onClick={wizard.goBack} disabled={state.isCancelling}>
						{t('back')}
					</Button>
				)}
				<Button
					variant="soft"
					onClick={() =>
						send('[CANCELLATION WIZARD HELP]', 'eventHelp', {
							step: stepConfig[state.currentStep].label,
						})
					}
				>
					{t('help')}
				</Button>
			</div>
			{state.isLoading && (
				<div aria-live="polite" className="flex items-center gap-2">
					<LoadingIndicator size="24" />
					{t('loadingAppointments')}
				</div>
			)}
			{state.error && state.currentStep !== 'review' && (
				<>
					<Alert color="danger" title={t('loadFailed')} description={t('loadFailed')} />
					<Button onClick={() => setLoadAttempt((value) => value + 1)} disabled={state.isLoading}>
						{t('retry')}
					</Button>
				</>
			)}
			{state.currentStep === 'selectAppointment' && !state.error && (
				<SelectAppointmentStep
					appointments={appointments.map(toSharedAppointment)}
					vehicles={bootstrap.vehicles.map(toSharedVehicle)}
					selectedAppointmentId={state.selectedAppointmentId}
					onSelect={(id) => {
						const appointment = appointments.find((item) => item.appointmentId === id);
						if (appointment) wizard.selectAppointment(id, appointment.dealerId);
					}}
					isLoading={state.isLoading}
					appointmentsLoaded={loaded}
					title={t('selectAppointment')}
					subtitle={t('selectCancelHelp')}
					emptyTitle={t('emptyTitle')}
					emptyMessage={t('emptyHelp')}
				/>
			)}
			{state.currentStep === 'review' && selected && (
				<ReviewStep
					appointment={selected}
					vehicles={bootstrap.vehicles}
					onCancel={cancel}
					isCancelling={state.isCancelling}
					error={state.error}
				/>
			)}
			{state.currentStep === 'review' && loaded && !selected && (
				<Alert color="warning" title={t('emptyTitle')} description={t('emptyHelp')} />
			)}
		</WidgetShell>
	);
}

const rootElement = document.getElementById('root');
if (rootElement)
	createRoot(rootElement).render(
		<StrictMode>
			<MCPAppProvider name="cancellation-wizard">
				<IntlWrapper>
					<CancellationWizard />
				</IntlWrapper>
			</MCPAppProvider>
		</StrictMode>,
	);
