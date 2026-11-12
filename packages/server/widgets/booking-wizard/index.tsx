import '../shared/main.css';
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FormattedMessage, useIntl } from 'react-intl';
import { MCPAppProvider, useMCPAppContext, useToolResponseMetadata, WidgetShell } from '../shared';
import { StepIndicatorCompact } from '../shared/components';
import { LoadingIndicator } from '../shared/components/ui';
import { IntlWrapper } from '../shared/i18n/IntlWrapper.js';
import { isAppointmentFuture } from '../shared/utils/formatters.js';
import { HelpPanel } from './components/HelpPanel.js';
import {
	useBookAppointment,
	useFindDealers,
	useGetBookingOptions,
	useGetServices,
	useGetTimeSlots,
} from './hooks/useToolCall.js';
import { useWizardState } from './hooks/useWizardState.js';
import { DealerStep } from './steps/DealerStep.js';
import { ReviewStep } from './steps/ReviewStep.js';
import { ServiceStep } from './steps/ServiceStep.js';
import { TimeSlotStep } from './steps/TimeSlotStep.js';
import { TransportStep } from './steps/TransportStep.js';
import { VehicleStep } from './steps/VehicleStep.js';
import {
	type BookingWizardBootstrap,
	type HelpContext,
	INITIAL_WIZARD_OPTIONS,
	WIZARD_STEPS,
	type WizardOptions,
	type WizardStepId,
} from './types.js';
import {
	bookingDateRange,
	bookingOdometer,
	bookingTimezone,
	buildCompletionMessage,
	flattenTimeslots,
	mapTransportOptions,
	recommendationMileage,
	translatedStepConfig,
} from './utils.js';

export function BookingWizard() {
	const intl = useIntl();
	const t = (id: string) => intl.formatMessage({ id });
	const bootstrap = useToolResponseMetadata<BookingWizardBootstrap & { viewUUID?: string }>();
	const selectedVehicleVin = bootstrap?.vehicles.some((vehicle) => vehicle.vin === bootstrap.selectedVehicleVin)
		? bootstrap.selectedVehicleVin
		: undefined;
	const wizard = useWizardState(bootstrap?.viewUUID, selectedVehicleVin);
	const { state } = wizard;
	const [options, setOptions] = useState<WizardOptions>(INITIAL_WIZARD_OPTIONS);
	const dealers = useFindDealers();
	const services = useGetServices();
	const slots = useGetTimeSlots();
	const transport = useGetBookingOptions();
	const booking = useBookAppointment();
	const mcp = useMCPAppContext();
	const [isBooking, setIsBooking] = useState(false);
	const bookingLock = useRef(false);
	const [bookingError, setBookingError] = useState<string | null>(null);
	const restored = useRef(false);
	const fetchGeneration = useRef(0);
	const customer = bootstrap?.customer;
	const vehicle = options.vehicles.find((v) => v.vin === state.vin) ?? null;
	const dealer = options.dealers.find((d) => d.id === state.dealerId) ?? null;
	const selectedServices = options.services.filter((s) => state.serviceIds.includes(s.id));
	const selectedTransport = options.transportOptions.find((o) => o.code === state.transportCode) ?? null;
	const timezone = bookingTimezone(dealer);
	const serviceFetchKey = ['timeSlot', 'transport', 'review'].includes(state.currentStep)
		? state.serviceIds.join('|')
		: '';
	const [retryVersion, setRetryVersion] = useState(0);

	useEffect(() => {
		if (bootstrap?.vehicles) setOptions((prev) => ({ ...prev, vehicles: bootstrap.vehicles }));
	}, [bootstrap?.vehicles]);

	// Fetch by current selections, not timers capturing the previous step's state.
	// Generation guards discard obsolete responses when the user navigates during a request.
	// biome-ignore lint/correctness/useExhaustiveDependencies: Selection-keyed fetch intentionally excludes result objects and callbacks recreated by the hooks.
	useEffect(() => {
		if (!bootstrap || !mcp?.app || wizard.isBookingComplete) return;
		if (wizard.wasRestored && !restored.current) {
			restored.current = true;
			wizard.clearRestoredFlag();
		}
		const generation = ++fetchGeneration.current;
		let cancelled = false;
		const active = () => !cancelled && generation === fetchGeneration.current;
		const load = async () => {
			if (state.currentStep === 'vehicle') return;
			wizard.setError(null);
			wizard.setLoading(true, `booking.loading.${state.currentStep === 'review' ? 'restore' : state.currentStep}`);
			try {
				let fetchedDealers = options.dealers;
				if (state.currentStep === 'dealer' || !fetchedDealers.length) {
					const result = await dealers.execute(
						customer?.address
							? {
									city: customer.address.city,
									state: customer.address.state,
									country: customer.address.country,
									...(customer.address.country === 'BR' && customer.address.zipCode
										? { postalCode: customer.address.zipCode }
										: {}),
								}
							: {},
					);
					if (!result) throw new Error('Dealer request failed');
					fetchedDealers = result.dealers;
					if (active()) setOptions((prev) => ({ ...prev, dealers: fetchedDealers }));
				}
				if (!active() || state.currentStep === 'dealer' || !state.dealerId || !state.vin) return;
				if (state.currentStep === 'services' || !options.services.length) {
					const result = await services.execute({
						dealerId: state.dealerId,
						vin: state.vin,
						...recommendationMileage(bootstrap.vehicles.find((v) => v.vin === state.vin)?.odometer),
					});
					if (!result?.services) throw new Error('Services request failed');
					if (active())
						setOptions((prev) => ({
							...prev,
							services: result.services ?? [],
						}));
				}
				if (!active() || state.currentStep === 'services' || !state.serviceIds.length) return;
				const dealerTimezone = bookingTimezone(fetchedDealers.find((d) => d.id === state.dealerId));
				if (state.currentStep === 'timeSlot' || !options.timeSlots.length) {
					const result = await slots.execute({
						dealerId: state.dealerId,
						vin: state.vin,
						...bookingDateRange(dealerTimezone),
						opCodeIDs: state.serviceIds,
					});
					if (!result) throw new Error('Slots request failed');
					if (active())
						setOptions((prev) => ({
							...prev,
							timeSlots: flattenTimeslots(result.availableTimeslots, dealerTimezone),
						}));
				}
				if (!active() || state.currentStep === 'timeSlot') return;
				if (state.currentStep === 'transport' || !options.transportOptions.length) {
					const result = await transport.execute({
						dealerId: state.dealerId,
						vin: state.vin,
						opCodeIDs: state.serviceIds,
					});
					if (!result) throw new Error('Transport request failed');
					if (active())
						setOptions((prev) => ({
							...prev,
							transportOptions: mapTransportOptions(result.transportationOptions ?? []),
						}));
				}
			} catch {
				if (active())
					wizard.setError(`booking.${state.currentStep === 'review' ? 'error' : state.currentStep}.error.body`);
			} finally {
				if (active()) wizard.setLoading(false);
			}
		};
		void load();
		return () => {
			cancelled = true;
		};
		// Selection changes exclusively trigger new requests; hook result objects are not stable.
	}, [
		bootstrap,
		mcp?.app,
		state.currentStep,
		state.vin,
		state.dealerId,
		serviceFetchKey,
		retryVersion,
		wizard.isBookingComplete,
	]);

	const retry = () => {
		wizard.setError(null);
		setRetryVersion((version) => version + 1);
	};
	const edit = (step: WizardStepId) => {
		if (!bookingLock.current)
			wizard.dispatch({
				type: 'REHYDRATE',
				state: { ...state, currentStep: step },
			});
	};
	const book = async () => {
		if (
			bookingLock.current ||
			!customer ||
			!vehicle ||
			!dealer ||
			!state.slot ||
			!selectedTransport ||
			!selectedServices.length ||
			!isAppointmentFuture(state.slot.date, state.slot.time, timezone)
		)
			return;
		bookingLock.current = true;
		setIsBooking(true);
		setBookingError(null);
		try {
			const result = await booking.execute({
				dealerId: dealer.id,
				appointmentDate: state.slot.date,
				appointmentTime: state.slot.time,
				additionalComments: state.notes || undefined,
				customer: {
					identifier: customer.id,
					name: { firstName: customer.firstName, lastName: customer.lastName },
					contactMethods: [
						{ type: 'email', value: customer.email },
						...(customer.phone ? [{ type: 'phone', value: customer.phone }] : []),
					],
				},
				vehicle: {
					vin: vehicle.vin,
					year: String(vehicle.year),
					make: vehicle.make,
					modelName: vehicle.model,
					...(vehicle.odometer !== undefined && {
						odometer: bookingOdometer(vehicle.odometer),
					}),
				},
				serviceOperations: selectedServices.map((s) => ({
					opCodeID: s.id,
					serviceOperationsDescription: s.name,
					price: s.priceEstimate.amount,
					laborHours: s.laborHours,
				})),
				transport: {
					code: selectedTransport.code,
					name: selectedTransport.name,
				},
			});
			if (!result?.appointment) throw new Error('Booking failed');
			const confirmation = result.appointment.confirmationNumber ?? result.appointment.appointmentId;
			wizard.persistBookingResult({
				appointmentId: result.appointment.appointmentId,
				confirmationNumber: confirmation,
			});
			wizard.markComplete();
			// Booking is already committed. Chat delivery failure must not invite a duplicate mutation.
			try {
				await mcp?.app?.sendMessage({
					role: 'user',
					content: [{ type: 'text', text: buildCompletionMessage(intl, confirmation) }],
				});
			} catch {
				/* Confirmation remains visible in UI. */
			}
		} catch {
			setBookingError('booking.error.body');
		} finally {
			bookingLock.current = false;
			setIsBooking(false);
		}
	};
	const startOver = () => {
		wizard.startOver();
		setOptions({
			...INITIAL_WIZARD_OPTIONS,
			vehicles: bootstrap?.vehicles ?? [],
		});
		setBookingError(null);
		dealers.reset();
		services.reset();
		slots.reset();
		transport.reset();
		booking.reset();
	};

	if (wizard.isBookingComplete)
		return (
			<WidgetShell className="p-4">
				<div className="text-center py-8">
					<h2 className="text-xl font-bold text-default mb-2">
						<FormattedMessage id="booking.success.title" />
					</h2>
					<p className="text-secondary mb-2">
						<FormattedMessage id="booking.success.body" />
					</p>
					{wizard.savedBookingResult && (
						<div className="mt-3 mb-6 text-sm">
							<p>
								<FormattedMessage
									id="booking.success.confirmation"
									values={{
										confirmation: wizard.savedBookingResult.confirmationNumber,
									}}
								/>
							</p>
							<p>
								<FormattedMessage id="booking.success.id" values={{ id: wizard.savedBookingResult.appointmentId }} />
							</p>
						</div>
					)}
					<button type="button" onClick={startOver} className="px-4 py-2 text-info hover:underline">
						<FormattedMessage id="booking.success.another" />
					</button>
				</div>
			</WidgetShell>
		);
	if (!bootstrap)
		return (
			<WidgetShell className="flex flex-col items-center justify-center py-12">
				<LoadingIndicator size="32" />
				<p className="text-secondary">
					<FormattedMessage id="booking.loading.bootstrap" />
				</p>
			</WidgetShell>
		);
	const helpContext: HelpContext = {
		currentStep: state.currentStep,
		selections: {
			vin: state.vin ?? undefined,
			vehicleDisplay: vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model}` : undefined,
			dealerId: state.dealerId ?? undefined,
			dealerName: dealer?.name,
			serviceIds: state.serviceIds,
			serviceNames: selectedServices.map((s) => s.name),
			slot: state.slot ?? undefined,
			transportCode: state.transportCode ?? undefined,
			transportName: selectedTransport?.name,
		},
		visibleOptions: {
			vehicles: options.vehicles.map((v) => ({
				vin: v.vin,
				display: `${v.year} ${v.make} ${v.model}`,
			})),
			dealers: options.dealers.map((d) => ({
				id: d.id,
				name: d.name,
				distance: d.distance,
			})),
			services: options.services.map((s) => ({
				id: s.id,
				name: s.name,
				price: s.priceEstimate.amount,
			})),
			timeSlots: [...new Set(options.timeSlots.map((s) => s.date))].map((date) => ({
				date,
				times: options.timeSlots.filter((s) => s.date === date && s.isAvailable).map((s) => s.time),
			})),
			transportOptions: options.transportOptions.map((o) => ({
				code: o.code,
				name: o.name,
				cost: o.estimatedCost,
			})),
		},
	};
	const error = state.error ? t('booking.error.body') : null;
	return (
		<WidgetShell className="p-4 min-h-100 relative">
			<StepIndicatorCompact
				steps={WIZARD_STEPS}
				stepConfig={translatedStepConfig(intl)}
				currentStep={state.currentStep}
			/>
			{wizard.canGoBack && (
				<button
					type="button"
					disabled={isBooking || state.isLoading}
					onClick={wizard.goBack}
					className="mb-4 text-sm text-secondary hover:text-default"
				>
					<FormattedMessage id="booking.back" />
				</button>
			)}
			{vehicle && state.currentStep !== 'vehicle' && (
				<div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-default p-3">
					<div>
						<p className="text-sm text-secondary">
							<FormattedMessage id="booking.selected" />
						</p>
						<p className="font-medium">
							{vehicle.year} {vehicle.make} {vehicle.model} {vehicle.trim}
						</p>
						<p className="text-sm text-secondary">
							<FormattedMessage id="booking.vehicle.vin" values={{ vin: vehicle.vin.slice(-8) }} />
						</p>
					</div>
					<button
						type="button"
						disabled={isBooking}
						onClick={() => edit('vehicle')}
						className="text-sm text-info hover:underline"
					>
						<FormattedMessage id="booking.vehicle.change" />
					</button>
				</div>
			)}
			{state.isLoading && (
				<output className="absolute inset-0 bg-surface-overlay flex items-center justify-center z-10">
					<div>
						<LoadingIndicator size="32" />
						<p className="text-sm text-secondary">{t(state.loadingMessage ?? 'booking.loading')}</p>
					</div>
				</output>
			)}
			{state.currentStep === 'vehicle' && (
				<VehicleStep
					vehicles={options.vehicles}
					selectedVin={state.vin}
					onSelect={(vin) => {
						wizard.selectVehicle(vin);
						setOptions((prev) => ({
							...INITIAL_WIZARD_OPTIONS,
							vehicles: prev.vehicles,
						}));
					}}
					onHelp={() => wizard.toggleHelp(true)}
					isLoading={state.isLoading}
				/>
			)}
			{state.currentStep === 'dealer' && (
				<DealerStep
					dealers={options.dealers}
					selectedDealerId={state.dealerId}
					preferredDealerId={bootstrap.preferredDealerId}
					onSelect={(id) => {
						wizard.selectDealer(id);
						setOptions((prev) => ({
							...prev,
							services: [],
							timeSlots: [],
							transportOptions: [],
						}));
					}}
					onHelp={() => wizard.toggleHelp(true)}
					isLoading={state.isLoading}
					error={error}
					onRetry={retry}
				/>
			)}
			{state.currentStep === 'services' && (
				<ServiceStep
					services={options.services}
					selectedIds={state.serviceIds}
					onSelect={wizard.setServices}
					onContinue={() => {
						wizard.confirmServices();
						setOptions((prev) => ({
							...prev,
							timeSlots: [],
							transportOptions: [],
						}));
					}}
					onHelp={() => wizard.toggleHelp(true)}
					isLoading={state.isLoading}
					error={error}
					onRetry={retry}
				/>
			)}
			{state.currentStep === 'timeSlot' && (
				<TimeSlotStep
					slots={options.timeSlots}
					selectedSlot={state.slot}
					onSelect={(date, time) => {
						wizard.selectTimeSlot(date, time);
						setOptions((prev) => ({ ...prev, transportOptions: [] }));
					}}
					onHelp={() => wizard.toggleHelp(true)}
					isLoading={state.isLoading}
					error={error}
					onRetry={retry}
					timezone={timezone}
				/>
			)}
			{state.currentStep === 'transport' && (
				<TransportStep
					options={options.transportOptions}
					selectedCode={state.transportCode}
					onSelect={wizard.selectTransport}
					onHelp={() => wizard.toggleHelp(true)}
					isLoading={state.isLoading}
					error={error}
					onRetry={retry}
				/>
			)}
			{state.currentStep === 'review' && (
				<ReviewStep
					customer={customer ?? null}
					vehicle={vehicle}
					dealer={dealer}
					services={selectedServices}
					slot={state.slot}
					transport={selectedTransport}
					notes={state.notes}
					onNotesChange={wizard.setNotes}
					onBook={book}
					onHelp={() => wizard.toggleHelp(true)}
					onEditStep={edit}
					isBooking={isBooking || state.isLoading}
					bookingError={bookingError ?? error}
				/>
			)}
			<HelpPanel
				isOpen={state.isHelpOpen}
				onClose={() => wizard.toggleHelp(false)}
				currentStep={state.currentStep}
				context={helpContext}
			/>
		</WidgetShell>
	);
}

const rootElement = typeof document === 'undefined' ? null : document.getElementById('root');
if (rootElement)
	createRoot(rootElement).render(
		<StrictMode>
			<MCPAppProvider name="booking-wizard">
				<IntlWrapper>
					<BookingWizard />
				</IntlWrapper>
			</MCPAppProvider>
		</StrictMode>,
	);
