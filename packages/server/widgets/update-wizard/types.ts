/**
 * Update Wizard Types
 *
 * Type definitions for the UI-led update wizard widget.
 * The wizard owns the state machine and enforces deterministic step order.
 *
 * Flow: selectAppointment -> editDetails -> reviewChanges -> success
 *
 * Editable fields: date/time, services, transportation, comments
 * NOT editable: vehicle (VIN), dealer (requires cancel + rebook)
 *
 * Domain shapes mirror the server tool outputs:
 * - Appointment: get_appointments / update_appointment
 * - Service (Operation): get_service_operations
 * - TransportOption (TransportationOption): get_booking_options
 * - TimeSlot derived from get_available_time_slots
 */

export const WIZARD_STEPS = ['selectAppointment', 'editDetails', 'reviewChanges', 'success'] as const;

export type WizardStepId = (typeof WIZARD_STEPS)[number];

export interface WizardStep {
	id: WizardStepId;
	/** React Intl message ID; resolved at render time. */
	label: string;
}

export const STEP_CONFIG: Record<WizardStepId, WizardStep> = {
	selectAppointment: {
		id: 'selectAppointment',
		label: 'appointment.appointment',
	},
	editDetails: { id: 'editDetails', label: 'appointment.edit' },
	reviewChanges: { id: 'reviewChanges', label: 'appointment.review' },
	success: { id: 'success', label: 'appointment.done' },
};

/**
 * Vehicle shape sourced from @openautoforum/mock-data brand exports. Mirrored
 * locally so the widget bundle does not import from the server package.
 */
export interface Vehicle {
	vin: string;
	customerId?: string;
	make: string;
	model: string;
	year: number;
	trim?: string;
	color?: string;
	odometer?: number | { value: number; uom: string };
	odometerUnit?: string;
	nickname?: string | null;
	primary?: boolean;
}

export interface CustomerAddress {
	street: string;
	city: string;
	state: string;
	zipCode: string;
	country: string;
}

export interface Customer {
	id: string;
	firstName: string;
	lastName: string;
	email: string;
	phone?: string;
	address?: CustomerAddress;
	preferredDealerId?: string;
}

export interface DealerAddress {
	street: string;
	city: string;
	state: string;
	zipCode: string;
	country: string;
}

export interface Dealer {
	id: string;
	name: string;
	brand: string;
	address: DealerAddress;
	phone: string;
	distance?: number | { value: number; uom: string };
	timezone?: string;
}

/**
 * Service mirrors the STAR Operation shape returned by get_service_operations.
 * The shape preserves the server field names (opCodeID, opCodeDescription)
 * so the wizard can send updates back unchanged.
 */
export interface Service {
	opCodeID: string;
	opCodeDescription?: string;
	serviceOperationsDescription?: string;
	customerComments?: string;
	price?: number;
	laborHours?: number;
	maintenance?: boolean;
}

/**
 * TimeSlot in the wizard's flat form. The server returns slots nested under
 * AppointmentTimeSlots.availableTimeslots.days[].timeslots[]; the hook
 * flattens this so the UI can simply pick (date, time) pairs.
 */
export interface TimeSlot {
	date: string;
	time: string;
	isAvailable: boolean;
}

/**
 * TransportOption mirrors the STAR TransportationOption shape returned by
 * get_booking_options. Optional fields default to undefined.
 */
export interface TransportOption {
	code: string;
	name: string;
	isValet?: boolean;
	isLoanerAvailable?: boolean;
	enabled?: boolean;
	comments?: string;
}

/** Canonical server appointment contract; imports are erased from the widget bundle. */
export type { Appointment } from '@openautoforum/standards/scheduling';

import type { Appointment } from '@openautoforum/standards/scheduling';

/**
 * Tracks which fields have been edited and their new values.
 * Only populated when user makes changes (undefined = use original value).
 * `serviceOpCodeIDs` and `transportCode` are the wire-level identifiers
 * that the wizard will send to scheduling.update_appointment.
 */
export interface EditedFields {
	appointmentDate?: string;
	appointmentTime?: string;
	serviceOpCodeIDs?: string[];
	transportCode?: string;
	additionalComments?: string;
}

/**
 * Which field is currently being edited (for inline expansion).
 */
export type EditingField = 'dateTime' | 'services' | 'transport' | 'comments' | null;

export interface WizardState {
	currentStep: WizardStepId;
	selectedDealerId: string | null;
	selectedAppointmentId: string | null;
	originalAppointment: Appointment | null;
	editedFields: EditedFields;
	editingField: EditingField;
	isLoading: boolean;
	loadingMessage: string | null;
	error: string | null;
	isUpdating: boolean;
}

export const INITIAL_WIZARD_STATE: WizardState = {
	currentStep: 'selectAppointment',
	selectedDealerId: null,
	selectedAppointmentId: null,
	originalAppointment: null,
	editedFields: {},
	editingField: null,
	isLoading: false,
	loadingMessage: null,
	error: null,
	isUpdating: false,
};

/**
 * Bootstrap data passed via _meta (toolResponseMetadata).
 * This data is NOT visible to the model — only the widget can access it.
 * This avoids triggering ChatGPT's data sharing elicitation modal.
 */
export interface UpdateWizardBootstrap {
	customer: Customer;
	vehicles: Vehicle[];
	dealers: Dealer[];
}

export type WizardAction =
	| { type: 'SELECT_APPOINTMENT'; appointment: Appointment }
	| { type: 'START_EDITING'; field: EditingField }
	| { type: 'CANCEL_EDITING' }
	| { type: 'SET_DATE_TIME'; date: string; time: string }
	| { type: 'SET_SERVICES'; serviceOpCodeIDs: string[] }
	| { type: 'SET_TRANSPORT'; transportCode: string }
	| { type: 'SET_COMMENTS'; comments: string }
	| { type: 'GO_TO_REVIEW' }
	| { type: 'GO_BACK' }
	| { type: 'UPDATE_SUCCESS' }
	| { type: 'SET_LOADING'; isLoading: boolean; message?: string }
	| { type: 'SET_UPDATING'; isUpdating: boolean }
	| { type: 'SET_ERROR'; error: string | null }
	| { type: 'START_OVER' }
	| { type: 'REHYDRATE'; state: Partial<WizardState> };

/**
 * Check if there are any pending changes to the appointment.
 */
export function hasChanges(editedFields: EditedFields): boolean {
	if (editedFields.appointmentDate !== undefined) return true;
	if (editedFields.appointmentTime !== undefined) return true;
	if (editedFields.serviceOpCodeIDs !== undefined) return true;
	if (editedFields.transportCode !== undefined) return true;
	if (editedFields.additionalComments !== undefined) return true;
	return false;
}

/**
 * Get the effective value for a field (edited or original).
 *
 * Note: the function returns the edited value if one exists, otherwise the
 * original value from the appointment. Returns undefined only when there is
 * no edited value AND no original appointment.
 */
export function getEffectiveValue<K extends keyof EditedFields>(
	field: K,
	editedFields: EditedFields,
	original: Appointment | null,
): EditedFields[K] | undefined {
	if (editedFields[field] !== undefined) {
		return editedFields[field];
	}
	if (!original) return undefined;

	switch (field) {
		case 'appointmentDate':
			return original.appointmentDate as EditedFields[K];
		case 'appointmentTime':
			return original.appointmentTime as EditedFields[K];
		case 'serviceOpCodeIDs':
			return (original.serviceOperations?.map((op) => op.opCodeID) ?? []) as EditedFields[K];
		case 'transportCode':
			return original.transport?.code as EditedFields[K];
		case 'additionalComments':
			return original.additionalComments as EditedFields[K];
		default:
			return undefined;
	}
}
