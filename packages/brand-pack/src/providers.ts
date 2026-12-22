import type { Appointment, AppointmentUpdates } from '@openautoforum/standards/scheduling';
import type { BookAppointmentInput } from '@openautoforum/standards/scheduling/operations';
import type { BrandPackConfig, BrandPackConfigInput, OpenAutoModule } from './config.js';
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

export interface CustomerProvider {
	list(): Promise<Customer[]>;
	findById(id: string): Promise<Customer | undefined>;
	vehiclesByCustomerId(customerId: string): Promise<VehicleWithEngine[]>;
	vehicleByVin(vin: string): Promise<VehicleWithEngine | undefined>;
}

export interface DealerProvider {
	serviceDealers(): Promise<Dealer[]>;
	inventorySellers(): Promise<Dealer[]>;
	/**
	 * Optional approximate location of a postal code in the pack's market. When it resolves, search_dealers uses
	 * the postal code as the search origin (ranked by distance) instead of an exact dealer postal-code filter.
	 */
	postalCodeLocation?(postalCode: string): Promise<{ latitude: number; longitude: number } | undefined>;
	/** Optional approximate location of a city in the pack's market; consulted before the built-in city table. */
	cityLocation?(city: string, state: string): Promise<{ latitude: number; longitude: number } | undefined>;
}

export interface InventoryProvider {
	list(): Promise<InventoryVehicle[]>;
	findByKey(vehicleKey: string): Promise<InventoryVehicle | undefined>;
}

export interface CatalogProvider {
	models(): Promise<CatalogModel[]>;
	versions(): Promise<CatalogVersion[]>;
	/** vehicleId -> image URL. */
	imageUrls(): Promise<Record<number, string>>;
	features(locale: string): Promise<CatalogFeatures>;
}

export interface ServiceProvider {
	services(locale: string): Promise<Service[]>;
	advisors(): Promise<Advisor[]>;
	transportOptions(locale: string): Promise<TransportOption[]>;
	isServiceCompatible(opCodeID: string, vin?: string): Promise<boolean>;
}

export interface SchedulingStore {
	create(booking: BookAppointmentInput, appointmentTimezone?: string): Promise<Appointment>;
	/** Cancelled appointments are treated as absent and return `undefined`. */
	getById(id: string): Promise<Appointment | undefined>;
	listByVin(vin: string, dealerId: string, startDate?: string, endDate?: string): Promise<Appointment[]>;
	listByDealerId(dealerId: string): Promise<Appointment[]>;
	update(id: string, updates: AppointmentUpdates): Promise<Appointment | undefined>;
	cancel(id: string): Promise<Appointment | undefined>;
}

export interface IdentityProvider {
	demoUsers(): Promise<{ id: string; email: string; displayName: string }[]>;
}

/** `scheduling` and `identity` are optional for every module: the server supplies defaults. */
export interface BrandPackProviders {
	customers?: CustomerProvider;
	dealers?: DealerProvider;
	inventory?: InventoryProvider;
	catalog?: CatalogProvider;
	service?: ServiceProvider;
	scheduling?: SchedulingStore;
	identity?: IdentityProvider;
}

export interface BrandPack {
	apiVersion: number;
	config: BrandPackConfigInput;
	providers: BrandPackProviders;
	assetsDir?: string;
}

export interface LoadedBrandPack {
	apiVersion: 1;
	config: BrandPackConfig;
	providers: BrandPackProviders;
	modules: OpenAutoModule[];
	assetsDir?: string;
}
