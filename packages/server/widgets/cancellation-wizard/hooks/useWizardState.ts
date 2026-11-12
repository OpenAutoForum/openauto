import { useEffect, useReducer, useRef } from 'react';
import { useIntl } from 'react-intl';
import { useMCPAppContext } from '../../shared/hooks/index.js';
import { createWizardStore, type WizardStore } from '../../shared/utils/wizard-storage.js';
import { INITIAL_WIZARD_STATE, WIZARD_STEPS, type WizardState, type WizardStepId } from '../types.js';

const STORAGE_KEY = 'wizard-cancellation';
const STEP_ORDER: WizardStepId[] = [...WIZARD_STEPS];

type WizardAction =
	| { type: 'SELECT_APPOINTMENT'; appointmentId: string; dealerId: string }
	| { type: 'GO_BACK' }
	| { type: 'SET_LOADING'; isLoading: boolean }
	| { type: 'SET_CANCELLING'; isCancelling: boolean }
	| { type: 'SET_ERROR'; error: string | null }
	| { type: 'SUCCESS' }
	| { type: 'START_OVER' }
	| { type: 'REHYDRATE'; state: Partial<WizardState> };

function getPreviousStep(step: WizardStepId): WizardStepId | null {
	const index = STEP_ORDER.indexOf(step);
	if (index <= 0 || step === 'success') return null;
	return STEP_ORDER[index - 1];
}

function wizardReducer(state: WizardState, action: WizardAction): WizardState {
	switch (action.type) {
		case 'SELECT_APPOINTMENT':
			return {
				...state,
				selectedAppointmentId: action.appointmentId,
				selectedDealerId: action.dealerId,
				currentStep: 'review',
				error: null,
			};
		case 'GO_BACK': {
			const previousStep = getPreviousStep(state.currentStep);
			if (!previousStep) return state;
			return {
				...state,
				currentStep: previousStep,
				selectedDealerId: previousStep === 'selectAppointment' ? null : state.selectedDealerId,
				selectedAppointmentId: null,
				error: null,
			};
		}
		case 'SET_LOADING':
			return { ...state, isLoading: action.isLoading };
		case 'SET_CANCELLING':
			return { ...state, isCancelling: action.isCancelling };
		case 'SET_ERROR':
			return { ...state, error: action.error, isCancelling: false };
		case 'SUCCESS':
			return {
				...state,
				currentStep: 'success',
				isCancelling: false,
				error: null,
			};
		case 'START_OVER':
			return INITIAL_WIZARD_STATE;
		case 'REHYDRATE':
			return {
				...INITIAL_WIZARD_STATE,
				...action.state,
				isLoading: false,
				isCancelling: false,
				error: null,
			};
		default:
			return state;
	}
}

export function useWizardState(viewUUID: string | undefined) {
	const intl = useIntl();
	const mcp = useMCPAppContext();
	const storeRef = useRef<WizardStore<Partial<WizardState>>>(createWizardStore(STORAGE_KEY, viewUUID));
	const rehydratingRef = useRef(false);
	const [state, dispatch] = useReducer(wizardReducer, INITIAL_WIZARD_STATE);

	useEffect(() => {
		const store = createWizardStore<Partial<WizardState>>(STORAGE_KEY, viewUUID);
		storeRef.current = store;

		if (!viewUUID) return;
		if (store.readCompleted()) {
			rehydratingRef.current = true;
			dispatch({ type: 'SUCCESS' });
			return;
		}

		const persisted = store.read();
		if (persisted?.selectedDealerId || persisted?.selectedAppointmentId) {
			rehydratingRef.current = true;
			dispatch({
				type: 'REHYDRATE',
				state: {
					...persisted,
					currentStep:
						(persisted.currentStep as string) === 'selectDealer'
							? 'selectAppointment'
							: (persisted.currentStep ?? 'selectAppointment'),
				},
			});
		}
	}, [viewUUID]);

	useEffect(() => {
		if (!viewUUID || state.currentStep === 'success') return;
		if (rehydratingRef.current) {
			rehydratingRef.current = false;
			return;
		}

		storeRef.current.write({
			currentStep: state.currentStep,
			selectedDealerId: state.selectedDealerId,
			selectedAppointmentId: state.selectedAppointmentId,
		});

		mcp?.app?.updateModelContext({
			content: [
				{
					type: 'text',
					text: JSON.stringify({
						locale: intl.locale,
						instruction: intl.formatMessage({ id: 'appointment.localeInstruction' }, { locale: intl.locale }),
						wizardStep: state.currentStep,
						selectedDealerId: state.selectedDealerId,
						selectedAppointmentId: state.selectedAppointmentId,
					}),
				},
			],
		});
	}, [mcp?.app, state.currentStep, state.selectedAppointmentId, state.selectedDealerId, viewUUID, intl]);

	return {
		state,
		selectAppointment: (appointmentId: string, dealerId: string) =>
			dispatch({ type: 'SELECT_APPOINTMENT', appointmentId, dealerId }),
		goBack: () => dispatch({ type: 'GO_BACK' }),
		setLoading: (isLoading: boolean) => dispatch({ type: 'SET_LOADING', isLoading }),
		setCancelling: (isCancelling: boolean) => dispatch({ type: 'SET_CANCELLING', isCancelling }),
		setError: (error: string | null) => dispatch({ type: 'SET_ERROR', error }),
		cancelSuccess: () => {
			storeRef.current.writeCompleted(true);
			dispatch({ type: 'SUCCESS' });
		},
		startOver: () => {
			storeRef.current.writeCompleted(false);
			dispatch({ type: 'START_OVER' });
		},
		canGoBack: getPreviousStep(state.currentStep) !== null,
	};
}
