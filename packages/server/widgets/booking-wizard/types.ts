import type { MetricValue } from '@openautoforum/standards/shared';

/**
 * Booking Wizard Types
 *
 * Type definitions for the UI-led booking wizard widget.
 * The wizard owns the state machine and enforces deterministic step order.
 */

// ============================================
// Step Definitions
// ============================================

export const WIZARD_STEPS = ['vehicle', 'dealer', 'services', 'timeSlot', 'transport', 'review'] as const;

export type WizardStepId = (typeof WIZARD_STEPS)[number];

export interface WizardStep {
	id: WizardStepId;
	label: string;
}

// Labels are message IDs; resolve them through React Intl before rendering.
export const STEP_CONFIG: Record<WizardStepId, WizardStep> = {
	vehicle: { id: 'vehicle', label: 'booking.step.vehicle' },
	dealer: { id: 'dealer', label: 'booking.step.dealer' },
	services: { id: 'services', label: 'booking.step.services' },
	timeSlot: { id: 'timeSlot', label: 'booking.step.timeSlot' },
	transport: { id: 'transport', label: 'booking.step.transport' },
	review: { id: 'review', label: 'booking.step.review' },
};

export type BookingMetric = number | MetricValue;

// ============================================
// Domain Types (local widget shapes)
// ============================================

export interface Vehicle {
	vin: string;
	make: string;
	model: string;
	year: number;
	trim?: string;
	color?: string;
	odometer?: BookingMetric;
	nickname?: string | null;
	primary?: boolean;
}

export interface Customer {
	id: string;
	firstName: string;
	lastName: string;
	email: string;
	phone?: string;
	address?: {
		street: string;
		city: string;
		state: string;
		zipCode: string;
		country: string;
	};
	preferredDealerId?: string;
}

export interface Dealer {
	id: string;
	name: string;
	address: {
		street: string;
		city: string;
		state: string;
		zipCode?: string;
		country?: string;
	};
	phone?: string;
	distance?: BookingMetric;
	timezone?: string;
}

// Local Service shape (maps from @openautoforum/standards Operation via the hook layer)
export interface Service {
	id: string;
	name: string;
	description?: string;
	category?: string;
	laborHours?: number;
	priceEstimate: {
		amount?: number;
		currency: string;
	};
	isPopular?: boolean;
}

export interface TimeSlot {
	date: string;
	time: string;
	isAvailable: boolean;
	advisorId?: string;
}

export interface TransportOption {
	code: string;
	name: string;
	description: string;
	isValet: boolean;
	isLoanerAvailable: boolean;
	estimatedCost: number;
	currency: string;
	isAvailable: boolean;
}

// ============================================
// Wizard State
// ============================================

export interface WizardState {
	currentStep: WizardStepId;

	// Selections
	vin: string | null;
	dealerId: string | null;
	serviceIds: string[];
	slot: { date: string; time: string } | null;
	transportCode: string | null;
	notes: string;

	// Loading/error
	isLoading: boolean;
	loadingMessage: string | null;
	error: string | null;

	// Help panel
	isHelpOpen: boolean;
}

export const INITIAL_WIZARD_STATE: WizardState = {
	currentStep: 'vehicle',
	vin: null,
	dealerId: null,
	serviceIds: [],
	slot: null,
	transportCode: null,
	notes: '',
	isLoading: false,
	loadingMessage: null,
	error: null,
	isHelpOpen: false,
};

// ============================================
// Wizard Options (cached from tool calls)
// ============================================

export interface WizardOptions {
	vehicles: Vehicle[];
	dealers: Dealer[];
	services: Service[];
	timeSlots: TimeSlot[];
	transportOptions: TransportOption[];
}

export const INITIAL_WIZARD_OPTIONS: WizardOptions = {
	vehicles: [],
	dealers: [],
	services: [],
	timeSlots: [],
	transportOptions: [],
};

// ============================================
// Bootstrap Data (from _meta toolResponseMetadata)
// ============================================

/**
 * Bootstrap data passed via _meta — NOT visible to the model.
 * Avoids triggering ChatGPT's data sharing elicitation modal.
 */
export interface BookingWizardBootstrap {
	customer: Customer;
	vehicles: Vehicle[];
	preferredDealerId?: string;
	selectedVehicleVin?: string;
}

// ============================================
// Help Context
// ============================================

export interface HelpContext {
	currentStep: WizardStepId;
	selections: {
		vin?: string;
		vehicleDisplay?: string;
		dealerId?: string;
		dealerName?: string;
		serviceIds?: string[];
		serviceNames?: string[];
		slot?: { date: string; time: string };
		transportCode?: string;
		transportName?: string;
	};
	visibleOptions: {
		vehicles?: Array<{ vin: string; display: string }>;
		dealers?: Array<{ id: string; name: string; distance?: BookingMetric }>;
		services?: Array<{ id: string; name: string; price?: number }>;
		timeSlots?: Array<{ date: string; times: string[] }>;
		transportOptions?: Array<{ code: string; name: string; cost: number }>;
	};
}

// ============================================
// Action Types
// ============================================

export type WizardAction =
	| { type: 'SELECT_VEHICLE'; vin: string }
	| { type: 'SELECT_DEALER'; dealerId: string }
	| { type: 'SET_SERVICES'; serviceIds: string[] }
	| { type: 'CONFIRM_SERVICES' }
	| { type: 'SELECT_TIME_SLOT'; date: string; time: string }
	| { type: 'SELECT_TRANSPORT'; transportCode: string }
	| { type: 'SET_NOTES'; notes: string }
	| { type: 'GO_BACK' }
	| { type: 'SET_LOADING'; isLoading: boolean; message?: string }
	| { type: 'SET_ERROR'; error: string | null }
	| { type: 'TOGGLE_HELP'; isOpen?: boolean }
	| { type: 'START_OVER' }
	| { type: 'REHYDRATE'; state: Partial<WizardState> }
	| { type: 'PRESELECT_VEHICLE'; vin: string }
	| { type: 'PRESELECT_DEALER'; dealerId: string }
	| { type: 'PRESELECT_SERVICES'; serviceIds: string[] };
