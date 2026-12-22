import type { Appointment } from '@openautoforum/standards/scheduling';

export const WIZARD_STEPS = ['selectAppointment', 'review', 'success'] as const;

export type WizardStepId = (typeof WIZARD_STEPS)[number];

export const STEP_CONFIG: Record<WizardStepId, { id: WizardStepId; label: string }> = {
	selectAppointment: {
		id: 'selectAppointment',
		label: 'appointment.appointment',
	},
	review: { id: 'review', label: 'appointment.review' },
	success: { id: 'success', label: 'appointment.done' },
};

export interface BootstrapCustomer {
	customerKey: string;
	name: {
		firstName: string;
		lastName: string;
	};
	preferredDealerId?: string;
}

export interface BootstrapVehicle {
	vehicleKey: string;
	vin: string;
	make: string;
	model: string;
	modelYear: string;
	trim?: string;
	color?: string;
	odometer?: number | { value: number; uom: string };
	odometerUnit?: string;
}

export interface BootstrapDealer {
	dealerId: string;
	dealerName: string;
	street?: string;
	city?: string;
	state?: string;
	zip?: string;
	contactDetails?: string;
	timezone?: string;
	distance?: {
		value: number;
		uom: string;
		display?: string;
	};
}

export interface CancellationWizardBootstrap {
	viewUUID?: string;
	customer: BootstrapCustomer;
	vehicles: BootstrapVehicle[];
	dealers: BootstrapDealer[];
}

export interface WizardState {
	currentStep: WizardStepId;
	selectedDealerId: string | null;
	selectedAppointmentId: string | null;
	isLoading: boolean;
	error: string | null;
	isCancelling: boolean;
}

export const INITIAL_WIZARD_STATE: WizardState = {
	currentStep: 'selectAppointment',
	selectedDealerId: null,
	selectedAppointmentId: null,
	isLoading: false,
	error: null,
	isCancelling: false,
};

export interface CancelResult {
	success: boolean;
	appointmentId: string;
	status: 'CANCELLED';
	message?: string;
}

export type StandardAppointment = Appointment;
