import { type BrandPackConfig, resolveLocalized } from '@openautoforum/brand-pack';
import type { GetSystemCapabilitiesOutput } from '@openautoforum/standards/capabilities/operations';
import { getPackConfig } from '../pack/active-pack.js';
import { type BackendMessageKey, backendMessage } from './backend-i18n.js';
import { resolveLocale } from './locale-config.js';
import { getEnabledModules, needsCustomerAndDealerTools, type OpenAutoModule } from './modules.js';

export const CAPABILITIES: GetSystemCapabilitiesOutput = {
	readable: [
		{
			resource: 'vehicle_catalog',
			description: 'Vehicle models, trim configurations, and feature-by-feature comparisons across makes',
			tools: ['search_products', 'get_product_trims', 'compare_products'],
		},
		{
			resource: 'inventory',
			description: 'Live dealer stock with pricing, availability, and location filtering',
			tools: ['search_inventory'],
		},
		{
			resource: 'dealers',
			description: 'Authorized dealer locations, addresses, and contact details',
			tools: ['search_dealers'],
		},
		{
			resource: 'services',
			description: 'Available service operations for a vehicle at a dealer',
			tools: ['get_service_operations'],
		},
		{
			resource: 'customer',
			description: 'Customer profile, registered vehicles, and existing appointments',
			tools: ['get_customer_profile', 'get_customer_vehicles', 'get_appointments'],
		},
		{
			resource: 'scheduling',
			description: 'Available appointment time slots at a dealer',
			tools: ['get_available_time_slots'],
		},
	],
	writable: [
		{
			resource: 'appointments',
			description: 'Book, reschedule, or cancel service appointments via guided wizard',
			tools: ['start_booking', 'start_update', 'start_cancellation'],
		},
	],
	summary: {
		canRead: [
			'vehicle catalog (models, trims, comparisons)',
			'live dealer inventory',
			'dealer locations',
			'service options',
			'customer profile, vehicles, and appointments',
			'available appointment time slots',
		],
		canWrite: ['service appointments (book, reschedule, cancel)'],
		cannotModify: ['customer profile', 'vehicle records', 'dealer data', 'pricing'],
	},
};

export function buildCapabilities(
	modules: readonly OpenAutoModule[] = getEnabledModules(),
	locale: string = resolveLocale(),
	config: BrandPackConfig = getPackConfig(),
): GetSystemCapabilitiesOutput {
	const shared = needsCustomerAndDealerTools(modules);
	const scheduler = modules.includes('serviceScheduler');
	const enabled = [
		modules.includes('productComparison'),
		modules.includes('inventory'),
		shared,
		scheduler,
		shared,
		scheduler,
	];
	// Explicit catalog keys keep resource/tool identifiers independent of language.
	const resourceKeys = ['vehicle_catalog', 'inventory', 'dealers', 'services', 'customer', 'scheduling'] as const;
	const simulated = resolveLocalized(config.notices.simulatedInventory, locale, config.defaultLocale);
	const message = (key: BackendMessageKey) =>
		simulated && (key === 'capabilities.inventory' || key === 'capabilities.read.inventory')
			? simulated
			: backendMessage(key, locale);
	// Without the scheduler the customer resource is the profile plus, when the pack serves them, owned vehicles.
	const customer = scheduler
		? undefined
		: config.ownedVehicles
			? {
					key: 'customerWithoutScheduler' as const,
					tools: ['get_customer_profile', 'get_customer_vehicles', 'get_vehicle_details'],
				}
			: { key: 'customerProfile' as const, tools: ['get_customer_profile'] };
	const readable = CAPABILITIES.readable.flatMap((entry, index) => {
		if (!enabled[index]) return [];
		const key = resourceKeys[index];
		const customerEntry = entry.resource === 'customer' ? customer : undefined;
		return [
			{
				...entry,
				description: message(customerEntry ? `capabilities.${customerEntry.key}` : `capabilities.${key}`),
				tools: customerEntry
					? [...customerEntry.tools]
					: entry.resource === 'inventory'
						? ['search_inventory', 'get_inventory_listing']
						: [...entry.tools],
			},
		];
	});
	const writable = scheduler
		? CAPABILITIES.writable.map((entry) => ({
				...entry,
				description: message('capabilities.appointments'),
				tools: [...entry.tools],
			}))
		: [];
	return {
		readable,
		writable,
		summary: {
			canRead: resourceKeys.flatMap((key, index) =>
				enabled[index]
					? [message(key === 'customer' && customer ? `capabilities.read.${customer.key}` : `capabilities.read.${key}`)]
					: [],
			),
			canWrite: scheduler ? [message('capabilities.write.appointments')] : [],
			cannotModify: [
				message('capabilities.restricted.customer'),
				message('capabilities.restricted.vehicles'),
				message('capabilities.restricted.dealers'),
				message('capabilities.restricted.pricing'),
			],
		},
	};
}
