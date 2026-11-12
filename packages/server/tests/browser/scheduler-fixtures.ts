// Fictional, deterministic provider data. Numeric prices are BRL, not converted USD.
import { market } from './test-brand.js';

export { market };
export const vehicle = {
	vehicleKey: 'DEMO-TM-1',
	vin: 'DEMO00000000000001',
	modelYear: '2026',
	make: 'Example Motors',
	model: 'Kestrix',
	color: 'Verde',
	isPrimary: true,
	odometer: { value: 12000, uom: 'km' },
};
export const dealer = {
	dealerId: 'TM1',
	dealerName: 'Example Motors Centro',
	street: 'Avenida Exemplo, 100',
	city: 'São Paulo',
	state: 'SP',
	zip: '01000-000',
	country: 'BR',
	contactDetails: '+5511900000000',
	website: 'https://dealer.example.com/contact',
	timezone: market.timezone,
	distance: { value: 2.5, uom: 'km' },
	position: { latitude: -23.55, longitude: -46.63 },
};
export const services = [
	{
		opCodeID: 'OIL',
		opCodeDescription: 'Troca de óleo',
		serviceOperationsDescription: 'Troca de óleo',
		price: 125.75,
		laborHours: 0.5,
		maintenance: true,
	},
	{
		opCodeID: 'TIRE',
		opCodeDescription: 'Rodízio de pneus',
		serviceOperationsDescription: 'Rodízio de pneus',
		price: 42.35,
		laborHours: 0.25,
	},
];
export const transport = {
	code: 'WAIT',
	name: 'Aguardar na concessionária',
	enabled: true,
	estimatedCost: 0,
	comments: 'Sala de espera demo',
};
export const customer = {
	id: 'DEMO-CUSTOMER',
	firstName: 'Taylor',
	lastName: 'Morgan',
	email: 'ana@example.test',
	phone: '+551155550101',
	preferredDealerId: dealer.dealerId,
	address: { city: 'São Paulo', state: 'SP', country: 'BR' },
};
export const wizardVehicle = { ...vehicle, year: 2026, primary: true };
export const wizardDealer = {
	id: dealer.dealerId,
	name: dealer.dealerName,
	address: {
		street: dealer.street,
		city: dealer.city,
		state: dealer.state,
		zipCode: dealer.zip,
	},
	distance: dealer.distance,
	timezone: dealer.timezone,
};
export const initialAppointment = {
	appointmentId: 'DEMO-APPT-1',
	confirmationNumber: 'DEMO-CONF-1',
	dealerId: dealer.dealerId,
	dealerName: dealer.dealerName,
	vin: vehicle.vin,
	appointmentDate: '2026-10-27',
	appointmentTime: '23:00',
	appointmentTimezone: market.timezone,
	status: 'BOOKED',
	serviceOperations: services,
	estimatedTotal: { value: 168.1, currencyCode: 'BRL' },
	transport: { code: transport.code, name: transport.name },
	additionalComments: 'Texto do usuário: não traduzir',
};
export const slotResult = {
	dealerId: dealer.dealerId,
	availableTimeslots: {
		days: [
			{
				calendarDate: '2026-10-27',
				isOpen: true,
				timeslots: [
					{ time: '21:00', isOpen: true }, // Elapsed in São Paulo at frozen 01:00 UTC.
					{ time: '23:00', isOpen: true }, // Future despite browser already being October 28.
					{ time: '23:30', isOpen: true },
				],
			},
			{
				calendarDate: '2026-10-28',
				isOpen: true,
				timeslots: [{ time: '09:00', isOpen: true }],
			},
		],
	},
};
export type SchedulerWidget =
	| 'booking-wizard'
	| 'update-wizard'
	| 'cancellation-wizard'
	| 'vehicle-list'
	| 'service-list'
	| 'dealer-list'
	| 'product-comparison';
export function bootstrap(widget: SchedulerWidget, state = 'ready') {
	const empty = state === 'empty';
	const multiple = state === 'multiple-appointments';
	if (widget === 'product-comparison' && state === 'regional-comparison')
		return {
			structuredContent: {
				vehicles: empty
					? []
					: [
							{
								vehicleId: '100000000101',
								make: 'Example Motors',
								model: 'Lumora One',
								modelYear: 2024,
								trimName: 'Base',
								msrp: 169900,
							},
							{
								vehicleId: '100000000102',
								make: 'Example Motors',
								model: 'Kestrix',
								modelYear: 2023,
								trimName: 'Premium',
								msrp: 209900,
							},
						],
				categories: [],
				focusCategories: ['general', 'pricing'],
			},
		};

	if (widget === 'product-comparison')
		return {
			structuredContent: {
				vehicles: empty
					? []
					: [
							{
								vehicleId: '100000000201',
								make: 'Example Motors',
								model: 'Kestrix',
								modelYear: 2026,
								trimName: 'Touring',
								msrp: 126590,
							},
							{
								vehicleId: '100000000202',
								make: 'Example Motors',
								model: 'Kestrix',
								modelYear: 2026,
								trimName: 'Sport Line',
								msrp: 128990,
							},
						],
				categories: [],
				focusCategories: ['engine', 'transmission'],
			},
		};

	if (widget === 'vehicle-list') {
		const vehicles = empty
			? []
			: state === 'multiple-vehicles'
				? [
						vehicle,
						{
							...vehicle,
							vehicleKey: 'DEMO-TM-2',
							vin: 'DEMO00000000000002',
							model: 'Lumora One',
							trim: 'Adventure Edition Long Range Special Package 4x4',
							isPrimary: false,
						},
					]
				: [vehicle];
		return { structuredContent: { vehicles, count: vehicles.length } };
	}
	if (widget === 'service-list') return { structuredContent: { serviceOperations: empty ? [] : services } };
	if (widget === 'dealer-list')
		return {
			structuredContent: {
				dealers: empty ? [] : [dealer],
				count: empty ? 0 : 1,
			},
		};
	if (widget === 'cancellation-wizard')
		return {
			_meta: {
				viewUUID: 'browser-cancel',
				customer: {
					customerKey: customer.id,
					name: { firstName: customer.firstName, lastName: customer.lastName },
				},
				vehicles: empty ? [] : [vehicle],
				dealers: multiple
					? [
							dealer,
							{
								...dealer,
								dealerId: 'SECOND',
								dealerName: 'Segunda concessionária',
							},
						]
					: [dealer],
			},
		};
	return {
		_meta: {
			viewUUID: `browser-${widget}`,
			customer,
			vehicles: empty ? [] : [wizardVehicle],
			dealers: multiple
				? [wizardDealer, { ...wizardDealer, id: 'SECOND', name: 'Segunda concessionária' }]
				: [wizardDealer],
		},
	};
}
