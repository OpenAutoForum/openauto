/**
 * useWizardState Hook
 *
 * Manages the booking wizard state machine with:
 * - Reset rules when upstream selections change
 * - Instance-scoped persistence to localStorage via viewUUID
 * - Model context updates via app.updateModelContext
 * - Deterministic step progression
 *
 * State is scoped by viewUUID (a server-generated unique ID per tool call)
 * to prevent cross-instance leakage between multiple wizard instances.
 */

import { useEffect, useReducer, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { useMCPAppContext } from '../../shared/hooks/use-mcp-app.js';
import { type BookingResult, createWizardStore, type WizardStore } from '../../shared/utils/wizard-storage.js';
import {
	INITIAL_WIZARD_STATE,
	WIZARD_STEPS,
	type WizardAction,
	type WizardState,
	type WizardStepId,
} from '../types.js';

const STORAGE_KEY = 'wizard-booking';

function getPreviousStep(currentStep: WizardStepId): WizardStepId | null {
	const currentIndex = WIZARD_STEPS.indexOf(currentStep);
	if (currentIndex > 0) {
		return WIZARD_STEPS[currentIndex - 1];
	}
	return null;
}

export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
	switch (action.type) {
		case 'SELECT_VEHICLE': {
			const isChangingVehicle = state.vin !== null && state.vin !== action.vin;
			return {
				...state,
				vin: action.vin,
				dealerId: isChangingVehicle ? null : state.dealerId,
				serviceIds: isChangingVehicle ? [] : state.serviceIds,
				slot: isChangingVehicle ? null : state.slot,
				transportCode: isChangingVehicle ? null : state.transportCode,
				currentStep: 'dealer',
				error: null,
			};
		}

		case 'SELECT_DEALER': {
			const isChangingDealer = state.dealerId !== null && state.dealerId !== action.dealerId;
			return {
				...state,
				dealerId: action.dealerId,
				serviceIds: isChangingDealer ? [] : state.serviceIds,
				slot: isChangingDealer ? null : state.slot,
				transportCode: isChangingDealer ? null : state.transportCode,
				currentStep: 'services',
				error: null,
			};
		}

		case 'SET_SERVICES': {
			const servicesChanged =
				JSON.stringify([...state.serviceIds].sort()) !== JSON.stringify([...action.serviceIds].sort());
			return {
				...state,
				serviceIds: action.serviceIds,
				slot: servicesChanged ? null : state.slot,
				transportCode: servicesChanged ? null : state.transportCode,
				error: null,
			};
		}

		case 'CONFIRM_SERVICES': {
			return { ...state, currentStep: 'timeSlot', error: null };
		}

		case 'SELECT_TIME_SLOT': {
			return {
				...state,
				slot: { date: action.date, time: action.time },
				currentStep: 'transport',
				error: null,
			};
		}

		case 'SELECT_TRANSPORT': {
			return {
				...state,
				transportCode: action.transportCode,
				currentStep: 'review',
				error: null,
			};
		}

		case 'SET_NOTES': {
			return { ...state, notes: action.notes };
		}

		case 'GO_BACK': {
			const previousStep = getPreviousStep(state.currentStep);
			if (previousStep) {
				return { ...state, currentStep: previousStep, error: null };
			}
			return state;
		}

		case 'SET_LOADING': {
			return {
				...state,
				isLoading: action.isLoading,
				loadingMessage: action.message ?? null,
			};
		}

		case 'SET_ERROR': {
			return {
				...state,
				error: action.error,
				isLoading: false,
				loadingMessage: null,
			};
		}

		case 'TOGGLE_HELP': {
			return { ...state, isHelpOpen: action.isOpen ?? !state.isHelpOpen };
		}

		case 'START_OVER': {
			return { ...INITIAL_WIZARD_STATE };
		}

		case 'REHYDRATE': {
			return {
				...INITIAL_WIZARD_STATE,
				...action.state,
				isLoading: false,
				loadingMessage: null,
				error: null,
				isHelpOpen: false,
			};
		}

		case 'PRESELECT_VEHICLE': {
			return { ...state, vin: action.vin };
		}

		case 'PRESELECT_DEALER': {
			return { ...state, dealerId: action.dealerId };
		}

		case 'PRESELECT_SERVICES': {
			return { ...state, serviceIds: action.serviceIds };
		}

		default:
			return state;
	}
}

export interface UseWizardStateReturn {
	state: WizardState;
	dispatch: React.Dispatch<WizardAction>;

	selectVehicle: (vin: string) => void;
	selectDealer: (dealerId: string) => void;
	setServices: (serviceIds: string[]) => void;
	confirmServices: () => void;
	selectTimeSlot: (date: string, time: string) => void;
	selectTransport: (transportCode: string) => void;
	setNotes: (notes: string) => void;
	goBack: () => void;
	setLoading: (isLoading: boolean, message?: string) => void;
	setError: (error: string | null) => void;
	toggleHelp: (isOpen?: boolean) => void;
	startOver: () => void;

	preselectVehicle: (vin: string) => void;
	preselectDealer: (dealerId: string) => void;
	preselectServices: (serviceIds: string[]) => void;

	canGoBack: boolean;
	isComplete: boolean;
	getStepProgress: () => { current: number; total: number };

	wasRestored: boolean;
	clearRestoredFlag: () => void;

	isBookingComplete: boolean;
	markComplete: () => void;
	clearComplete: () => void;

	savedBookingResult: BookingResult | null;
	persistBookingResult: (result: BookingResult | null) => void;
}

export function useWizardState(viewUUID: string | undefined, selectedVehicleVin?: string): UseWizardStateReturn {
	const mcp = useMCPAppContext();
	const intl = useIntl();
	const storeRef = useRef<WizardStore<Partial<WizardState>>>(createWizardStore(STORAGE_KEY, viewUUID));
	const rehydratingRef = useRef(false);

	const [wasRestored, setWasRestored] = useState(false);
	const [state, dispatch] = useReducer(wizardReducer, {
		...INITIAL_WIZARD_STATE,
		...(selectedVehicleVin ? { vin: selectedVehicleVin, currentStep: 'dealer' as const } : {}),
	});
	const [isBookingComplete, setIsBookingComplete] = useState(false);
	const [savedBookingResult, setSavedBookingResult] = useState<BookingResult | null>(null);

	useEffect(() => {
		const store = createWizardStore<Partial<WizardState>>(STORAGE_KEY, viewUUID);
		storeRef.current = store;

		if (!viewUUID) return;

		const completed = store.readCompleted();
		setIsBookingComplete(completed);
		setSavedBookingResult(completed ? store.readBookingResult() : null);
		if (completed) {
			return;
		}

		const persisted = store.read();
		if (persisted) {
			rehydratingRef.current = true;
			dispatch({ type: 'REHYDRATE', state: persisted as WizardState });
			setWasRestored(true);
		} else {
			rehydratingRef.current = true;
			dispatch({
				type: 'REHYDRATE',
				state: {
					...INITIAL_WIZARD_STATE,
					...(selectedVehicleVin ? { vin: selectedVehicleVin, currentStep: 'dealer' } : {}),
				},
			});
			setWasRestored(false);
		}
	}, [viewUUID, selectedVehicleVin]);

	useEffect(() => {
		if (!viewUUID) return;
		if (isBookingComplete) return;
		if (rehydratingRef.current) {
			rehydratingRef.current = false;
			return;
		}

		const persistableState: Partial<WizardState> = {
			currentStep: state.currentStep,
			vin: state.vin,
			dealerId: state.dealerId,
			serviceIds: state.serviceIds,
			slot: state.slot,
			transportCode: state.transportCode,
			notes: state.notes,
		};
		storeRef.current.write(persistableState);

		if (mcp?.app) {
			mcp.app.updateModelContext({
				content: [
					{
						type: 'text',
						text: `${JSON.stringify({
							wizardStep: state.currentStep,
							vin: state.vin,
							dealerId: state.dealerId,
							serviceCount: state.serviceIds.length,
							locale: intl.locale,
						})}\n${intl.formatMessage({ id: 'booking.event.locale' }, { locale: intl.locale })}`,
					},
				],
			});
		}
	}, [
		viewUUID,
		state.currentStep,
		state.vin,
		state.dealerId,
		state.serviceIds,
		state.slot,
		state.transportCode,
		state.notes,
		isBookingComplete,
		mcp?.app,
		intl,
	]);

	const selectVehicle = (vin: string) => dispatch({ type: 'SELECT_VEHICLE', vin });
	const selectDealer = (dealerId: string) => dispatch({ type: 'SELECT_DEALER', dealerId });
	const setServices = (serviceIds: string[]) => dispatch({ type: 'SET_SERVICES', serviceIds });
	const confirmServices = () => dispatch({ type: 'CONFIRM_SERVICES' });
	const selectTimeSlot = (date: string, time: string) => dispatch({ type: 'SELECT_TIME_SLOT', date, time });
	const selectTransport = (transportCode: string) => dispatch({ type: 'SELECT_TRANSPORT', transportCode });
	const setNotes = (notes: string) => dispatch({ type: 'SET_NOTES', notes });
	const goBack = () => dispatch({ type: 'GO_BACK' });
	const setLoading = (isLoading: boolean, message?: string) => dispatch({ type: 'SET_LOADING', isLoading, message });
	const setError = (error: string | null) => dispatch({ type: 'SET_ERROR', error });
	const toggleHelp = (isOpen?: boolean) => dispatch({ type: 'TOGGLE_HELP', isOpen });

	const startOver = () => {
		dispatch({ type: 'START_OVER' });
		storeRef.current.writeCompleted(false);
		storeRef.current.writeBookingResult(null);
		setIsBookingComplete(false);
		setSavedBookingResult(null);
	};

	const persistBookingResult = (result: BookingResult | null) => {
		storeRef.current.writeBookingResult(result);
		setSavedBookingResult(result);
	};

	const preselectVehicle = (vin: string) => dispatch({ type: 'PRESELECT_VEHICLE', vin });
	const preselectDealer = (dealerId: string) => dispatch({ type: 'PRESELECT_DEALER', dealerId });
	const preselectServices = (serviceIds: string[]) => dispatch({ type: 'PRESELECT_SERVICES', serviceIds });

	const canGoBack = state.currentStep !== 'vehicle';
	const isComplete =
		state.vin !== null &&
		state.dealerId !== null &&
		state.serviceIds.length > 0 &&
		state.slot !== null &&
		state.transportCode !== null;

	const getStepProgress = () => {
		const currentIndex = WIZARD_STEPS.indexOf(state.currentStep);
		return { current: currentIndex + 1, total: WIZARD_STEPS.length };
	};

	const clearRestoredFlag = () => setWasRestored(false);

	const markComplete = () => {
		storeRef.current.writeCompleted(true);
		setIsBookingComplete(true);
	};

	const clearComplete = () => {
		storeRef.current.writeCompleted(false);
		setIsBookingComplete(false);
	};

	return {
		state,
		dispatch,
		selectVehicle,
		selectDealer,
		setServices,
		confirmServices,
		selectTimeSlot,
		selectTransport,
		setNotes,
		goBack,
		setLoading,
		setError,
		toggleHelp,
		startOver,
		preselectVehicle,
		preselectDealer,
		preselectServices,
		canGoBack,
		isComplete,
		getStepProgress,
		wasRestored,
		clearRestoredFlag,
		isBookingComplete,
		markComplete,
		clearComplete,
		savedBookingResult,
		persistBookingResult,
	};
}
