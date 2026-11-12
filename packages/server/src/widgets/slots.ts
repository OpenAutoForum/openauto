export const WIDGET_SLOTS = {
	'vehicle-list': {
		defaultWidget: 'vehicle-list',
		tools: ['get_customer_vehicles'],
		description:
			"Displays the customer's vehicles with year, make, model, color, mileage, and VIN. Do not list or repeat these details.",
	},
	'service-list': {
		defaultWidget: 'service-list',
		tools: ['get_service_operations'],
		description:
			'Displays available services with name, description, category, price estimate, and labor time. Do not list or summarize services.',
	},
	'dealer-list': {
		defaultWidget: 'dealer-list',
		tools: ['search_dealers'],
		description:
			'Displays nearby dealers with name, address, phone number, and distance. Do not list or repeat these details.',
	},
	'booking-wizard': {
		defaultWidget: 'booking-wizard',
		tools: ['start_booking'],
		description:
			'An interactive booking wizard that guides through vehicle selection, dealer selection, service selection, time slot selection, transportation selection, and final booking. The wizard handles all selections through its UI — do NOT ask for selections in chat.',
	},
	'cancellation-wizard': {
		defaultWidget: 'cancellation-wizard',
		tools: ['start_cancellation'],
		description:
			'An interactive cancellation wizard for permanently cancelling appointments. Shows appointment details for review before confirming. Cancellation is permanent and cannot be undone. Do not ask for selections in chat.',
	},
	'update-wizard': {
		defaultWidget: 'update-wizard',
		tools: ['start_update'],
		description:
			'An interactive update wizard for modifying appointment details (date/time, services, transportation, comments). Shows a side-by-side comparison before confirming changes. Do NOT ask for selections in chat.',
	},
} as const;

export type WidgetSlotId = keyof typeof WIDGET_SLOTS;
