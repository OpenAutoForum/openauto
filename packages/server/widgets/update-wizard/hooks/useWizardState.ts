/**
 * Update Wizard State Management
 *
 * Reducer-based state machine for the update wizard.
 * The UI drives step transitions — the assistant must not control flow.
 *
 * State is scoped by viewUUID (a server-generated unique ID per tool call)
 * to prevent cross-instance leakage between multiple wizard instances.
 * @see https://modelcontextprotocol.github.io/ext-apps/api/documents/Patterns.html#persisting-view-state
 *
 * Model awareness: app.updateModelContext() keeps the assistant informed of progress.
 */

import { useEffect, useReducer, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { useMCPAppContext } from '../../shared/hooks/use-mcp-app.js';
import { createWizardStore, type WizardStore } from '../../shared/utils/wizard-storage.js';
import {
	type Appointment,
	type EditingField,
	INITIAL_WIZARD_STATE,
	WIZARD_STEPS,
	type WizardAction,
	type WizardState,
	type WizardStepId,
} from '../types.js';

/** Storage key base — scoped by viewUUID at runtime. */
const STORAGE_KEY = 'wizard-update';

const STEP_ORDER: WizardStepId[] = [...WIZARD_STEPS];

function getPreviousStep(currentStep: WizardStepId): WizardStepId | null {
	const currentIndex = STEP_ORDER.indexOf(currentStep);
	// Can't go back from first step or success
	if (currentIndex <= 0 || currentStep === 'success') return null;
	return STEP_ORDER[currentIndex - 1];
}

function wizardReducer(state: WizardState, action: WizardAction): WizardState {
	switch (action.type) {
		case 'SELECT_APPOINTMENT': {
			// User clicked an appointment card — store original and advance to edit
			return {
				...state,
				selectedAppointmentId: action.appointment.appointmentId,
				selectedDealerId: action.appointment.dealerId,
				originalAppointment: action.appointment,
				currentStep: 'editDetails',
				editedFields: {},
				editingField: null,
				error: null,
			};
		}

		case 'START_EDITING': {
			return { ...state, editingField: action.field };
		}

		case 'CANCEL_EDITING': {
			return { ...state, editingField: null };
		}

		case 'SET_DATE_TIME': {
			return {
				...state,
				editedFields: {
					...state.editedFields,
					appointmentDate: action.date,
					appointmentTime: action.time,
				},
				editingField: null,
			};
		}

		case 'SET_SERVICES': {
			return {
				...state,
				editedFields: {
					...state.editedFields,
					serviceOpCodeIDs: action.serviceOpCodeIDs,
				},
				editingField: null,
			};
		}

		case 'SET_TRANSPORT': {
			return {
				...state,
				editedFields: {
					...state.editedFields,
					transportCode: action.transportCode,
				},
				editingField: null,
			};
		}

		case 'SET_COMMENTS': {
			return {
				...state,
				editedFields: {
					...state.editedFields,
					additionalComments: action.comments,
				},
				editingField: null,
			};
		}

		case 'GO_TO_REVIEW': {
			return {
				...state,
				currentStep: 'reviewChanges',
				editingField: null,
				error: null,
			};
		}

		case 'GO_BACK': {
			const previousStep = getPreviousStep(state.currentStep);
			if (!previousStep) return state;

			// Going back from edit clears the selected appointment so the user
			// can pick a different one without leaking edits across appointments
			if (state.currentStep === 'editDetails' && previousStep === 'selectAppointment') {
				return {
					...state,
					currentStep: previousStep,
					selectedDealerId: null,
					selectedAppointmentId: null,
					originalAppointment: null,
					editedFields: {},
					editingField: null,
					error: null,
				};
			}

			// Going back from review preserves edits so the user can refine them
			if (state.currentStep === 'reviewChanges' && previousStep === 'editDetails') {
				return {
					...state,
					currentStep: previousStep,
					editingField: null,
					error: null,
				};
			}

			return { ...state, currentStep: previousStep, error: null };
		}

		case 'UPDATE_SUCCESS': {
			return {
				...state,
				currentStep: 'success',
				isUpdating: false,
				error: null,
			};
		}

		case 'SET_LOADING': {
			return {
				...state,
				isLoading: action.isLoading,
				loadingMessage: action.message ?? null,
			};
		}

		case 'SET_UPDATING': {
			return { ...state, isUpdating: action.isUpdating };
		}

		case 'SET_ERROR': {
			return { ...state, error: action.error, isUpdating: false };
		}

		case 'START_OVER': {
			return { ...INITIAL_WIZARD_STATE };
		}

		case 'REHYDRATE': {
			return {
				...INITIAL_WIZARD_STATE,
				...action.state,
				// Always reset transient states
				isLoading: false,
				loadingMessage: null,
				isUpdating: false,
				error: null,
			};
		}

		default:
			return state;
	}
}

export function useWizardState(viewUUID: string | undefined) {
	const intl = useIntl();
	const mcp = useMCPAppContext();
	const storeRef = useRef<WizardStore<Partial<WizardState>>>(createWizardStore(STORAGE_KEY, viewUUID));
	// Guards the persist effect from overwriting good data with INITIAL_WIZARD_STATE
	// on the same render cycle where rehydration dispatches REHYDRATE.
	const rehydratingRef = useRef(false);

	const [wasRestored, setWasRestored] = useState(false);

	// Start fresh — viewUUID may not be available yet on non-ChatGPT hosts.
	// Rehydration happens in the effect below once viewUUID resolves.
	const [state, dispatch] = useReducer(wizardReducer, INITIAL_WIZARD_STATE);

	// Update completion state — deferred until viewUUID is available
	const [isUpdateComplete, setIsUpdateComplete] = useState(false);

	// When viewUUID becomes available (or changes), update the store and rehydrate
	useEffect(() => {
		const store = createWizardStore<Partial<WizardState>>(STORAGE_KEY, viewUUID);
		storeRef.current = store;

		if (!viewUUID) return;

		// Check completed flag first — show the success screen
		if (store.readCompleted()) {
			rehydratingRef.current = true;
			setIsUpdateComplete(true);
			dispatch({ type: 'UPDATE_SUCCESS' });
			return;
		}

		const persisted = store.read();
		if (
			persisted &&
			((persisted as WizardState).selectedDealerId || (persisted as WizardState).selectedAppointmentId)
		) {
			// Block the persist effect until the REHYDRATE dispatch has re-rendered
			rehydratingRef.current = true;
			dispatch({
				type: 'REHYDRATE',
				state: {
					...(persisted as WizardState),
					currentStep:
						(persisted.currentStep as string) === 'selectDealer'
							? 'selectAppointment'
							: (persisted.currentStep ?? 'selectAppointment'),
					isLoading: false,
					isUpdating: false,
				},
			});
			setWasRestored(true);
		}
	}, [viewUUID]);

	// Persist state changes to localStorage + update model context
	useEffect(() => {
		if (!viewUUID) return;
		if (isUpdateComplete) return;
		// Skip the first run after rehydration dispatched — state hasn't updated yet.
		// The REHYDRATE re-render will clear this flag and persist the correct state.
		if (rehydratingRef.current) {
			rehydratingRef.current = false;
			return;
		}

		const persistableState: Partial<WizardState> = {
			currentStep: state.currentStep,
			selectedDealerId: state.selectedDealerId,
			selectedAppointmentId: state.selectedAppointmentId,
			originalAppointment: state.originalAppointment,
			editedFields: state.editedFields,
		};

		storeRef.current.write(persistableState);

		// Update model context so the assistant knows current progress
		if (mcp?.app) {
			mcp.app.updateModelContext({
				content: [
					{
						type: 'text',
						text: JSON.stringify({
							locale: intl.locale,
							instruction: intl.formatMessage({ id: 'appointment.localeInstruction' }, { locale: intl.locale }),
							wizardStep: state.currentStep,
							selectedDealerId: state.selectedDealerId,
							selectedAppointmentId: state.selectedAppointmentId,
							hasEdits: Object.keys(state.editedFields).length > 0,
						}),
					},
				],
			});
		}
	}, [
		viewUUID,
		state.currentStep,
		state.selectedDealerId,
		state.selectedAppointmentId,
		state.originalAppointment,
		state.editedFields,
		isUpdateComplete,
		mcp?.app,
		intl,
	]);

	const clearRestoredFlag = () => {
		setWasRestored(false);
	};

	const selectAppointment = (appointment: Appointment) => {
		dispatch({ type: 'SELECT_APPOINTMENT', appointment });
	};

	const startEditing = (field: EditingField) => {
		dispatch({ type: 'START_EDITING', field });
	};

	const cancelEditing = () => {
		dispatch({ type: 'CANCEL_EDITING' });
	};

	const setDateTime = (date: string, time: string) => {
		dispatch({ type: 'SET_DATE_TIME', date, time });
	};

	const setServices = (serviceOpCodeIDs: string[]) => {
		dispatch({ type: 'SET_SERVICES', serviceOpCodeIDs });
	};

	const setTransport = (transportCode: string) => {
		dispatch({ type: 'SET_TRANSPORT', transportCode });
	};

	const setComments = (comments: string) => {
		dispatch({ type: 'SET_COMMENTS', comments });
	};

	const goToReview = () => {
		dispatch({ type: 'GO_TO_REVIEW' });
	};

	const goBack = () => {
		dispatch({ type: 'GO_BACK' });
	};

	const setLoading = (isLoading: boolean, message?: string) => {
		dispatch({ type: 'SET_LOADING', isLoading, message });
	};

	const setUpdating = (isUpdating: boolean) => {
		dispatch({ type: 'SET_UPDATING', isUpdating });
	};

	const setError = (error: string | null) => {
		dispatch({ type: 'SET_ERROR', error });
	};

	const startOver = () => {
		dispatch({ type: 'START_OVER' });
		storeRef.current.writeCompleted(false);
		setIsUpdateComplete(false);
	};

	const canGoBack = state.currentStep !== 'selectAppointment' && state.currentStep !== 'success';

	const markComplete = () => {
		dispatch({ type: 'UPDATE_SUCCESS' });
		storeRef.current.writeCompleted(true);
		setIsUpdateComplete(true);
	};

	const clearComplete = () => {
		storeRef.current.writeCompleted(false);
		setIsUpdateComplete(false);
	};

	return {
		state,
		dispatch,
		selectAppointment,
		startEditing,
		cancelEditing,
		setDateTime,
		setServices,
		setTransport,
		setComments,
		goToReview,
		goBack,
		setLoading,
		setUpdating,
		setError,
		startOver,
		canGoBack,
		wasRestored,
		clearRestoredFlag,
		isUpdateComplete,
		markComplete,
		clearComplete,
	};
}
