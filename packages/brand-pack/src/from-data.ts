import { advisors as defaultAdvisors, localizeServices, localizeTransportOptions } from './defaults/index.js';
import { services as defaultServices, transportOptions as defaultTransportOptions } from './defaults/index.js';
import type {
	Advisor,
	CatalogFeatures,
	CatalogModel,
	CatalogVersion,
	Customer,
	Dealer,
	InventoryVehicle,
	Service,
	TransportOption,
	VehicleWithEngine,
} from './data-types.js';
import type { BrandPackProviders } from './providers.js';

export interface PackData {
	customers?: Customer[];
	/** Vehicles carry `customerId`. */
	vehicles?: VehicleWithEngine[];
	dealers?: Dealer[];
	/** Defaults to `dealers`. */
	inventorySellers?: Dealer[];
	inventory?: InventoryVehicle[];
	catalog?: {
		models: CatalogModel[];
		versions: CatalogVersion[];
		/** vehicleId -> image URL. */
		imageUrls: Record<number, string>;
		/** Keyed by locale; falls back to `defaultLocale`, then the first entry. */
		features: Record<string, CatalogFeatures>;
	};
	/** Defaults to `defaults.services`. */
	services?: Service[];
	/** Defaults to `defaults.advisors`. */
	advisors?: Advisor[];
	/** Defaults to `defaults.transportOptions`. */
	transportOptions?: TransportOption[];
}

export interface FromDataOptions {
	defaultLocale?: string;
}

/**
 * Builds the five data providers from plain data. Only providers whose data exists are created;
 * `scheduling` and `identity` are left to the server defaults. The service provider is always
 * created because services, advisors and transport options have defaults.
 */
export function fromData(data: PackData, options: FromDataOptions = {}): BrandPackProviders {
	const providers: BrandPackProviders = {};
	const vehicles = data.vehicles ?? [];

	if (data.customers) {
		const customers = data.customers;
		providers.customers = {
			list: async () => customers,
			findById: async (id) => customers.find((c) => c.id === id),
			vehiclesByCustomerId: async (customerId) => vehicles.filter((v) => v.customerId === customerId),
			vehicleByVin: async (vin) => vehicles.find((v) => v.vin === vin),
		};
	}

	if (data.dealers) {
		const dealers = data.dealers;
		const sellers = data.inventorySellers ?? dealers;
		providers.dealers = {
			serviceDealers: async () => dealers,
			inventorySellers: async () => sellers,
		};
	}

	if (data.inventory) {
		const inventory = data.inventory;
		providers.inventory = {
			list: async () => inventory,
			findByKey: async (vehicleKey) => inventory.find((v) => v.vehicleKey === vehicleKey),
		};
	}

	if (data.catalog) {
		const catalog = data.catalog;
		providers.catalog = {
			models: async () => catalog.models,
			versions: async () => catalog.versions,
			imageUrls: async () => catalog.imageUrls,
			features: async (locale) =>
				catalog.features[locale] ??
				(options.defaultLocale ? catalog.features[options.defaultLocale] : undefined) ??
				Object.values(catalog.features)[0] ??
				{},
		};
	}

	const services = data.services ?? defaultServices;
	const advisors = data.advisors ?? defaultAdvisors;
	const transportOptions = data.transportOptions ?? defaultTransportOptions;
	providers.service = {
		services: async (locale) => localizeServices(services, locale),
		advisors: async () => advisors,
		transportOptions: async (locale) => localizeTransportOptions(transportOptions, locale),
		isServiceCompatible: async (opCodeID, vin) => {
			if (!vin) return true;
			const service = services.find((s) => s.opCodeID === opCodeID);
			if (!service?.requiresCombustionEngine) return true;
			return vehicles.find((v) => v.vin === vin)?.engineType !== 'electric';
		},
	};

	return providers;
}
