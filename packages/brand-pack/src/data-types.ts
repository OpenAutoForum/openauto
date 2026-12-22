// Entity shapes that brand-pack providers return. These are provider-native shapes;
// tool handlers translate them to @openautoforum/standards types.

import type { InventoryStatusType, OdometerUnit } from '@openautoforum/standards/shared';
import type { InventoryHighlight, InventoryPriceChange } from '@openautoforum/standards/vehicle';

export type Address = {
	street: string;
	city: string;
	state: string;
	zipCode: string;
	country: string;
};

export type Customer = {
	id: string;
	firstName: string;
	lastName: string;
	email: string;
	phone?: string;
	address?: Address;
	preferredDealerId?: string;
	preferredContactChannel?: 'EMAIL' | 'PHONE' | 'SMS';
	timezone?: string;
};

export type Vehicle = {
	vin: string;
	customerId?: string;
	make: string;
	model: string;
	year: number;
	trim?: string;
	color?: string;
	odometer?: number;
	/** Source unit; omitted values are read as miles (mi). */
	odometerUnit?: OdometerUnit;
	nickname?: string | null;
	primary?: boolean;
};

export type VehicleWithEngine = Vehicle & {
	engineType: 'gas' | 'diesel' | 'electric' | 'hybrid';
};

export type DealerHours = {
	open: string;
	close: string;
};

export type DealerServiceHours = {
	monday: DealerHours | null;
	tuesday: DealerHours | null;
	wednesday: DealerHours | null;
	thursday: DealerHours | null;
	friday: DealerHours | null;
	saturday: DealerHours | null;
	sunday: DealerHours | null;
};

export type Dealer = {
	id: string;
	name: string;
	brand: string;
	address: Address;
	location: {
		latitude: number;
		longitude: number;
	};
	phone: string;
	email?: string;
	website?: string;
	serviceHours?: DealerServiceHours;
	services?: string[];
	certifications?: string[];
	distance?: number;
};

export type Discount = {
	code: string;
	description: string;
	price: number;
};

/** A bookable service operation (STAR `opCodeID` naming is preserved). */
export type Service = {
	opCodeID: string;
	opCodeDescription: string;
	customerComments?: string;
	serviceOperationsDescription?: string;
	package?: string;
	maintenance?: boolean;
	validation?: boolean;
	price?: number;
	laborHours?: number;
	discounts?: Discount[];
	/** When true, `isServiceCompatible` rejects electric vehicles for this service. */
	requiresCombustionEngine?: boolean;
};

export type TransportOption = {
	code: string;
	name: string;
	isValet: boolean;
	isLoanerAvailable: boolean;
	enabled: boolean;
	comments?: string;
};

export type Advisor = {
	advisorId: string;
	name: string;
	jobTitle: string;
	email: string;
	imageUrl?: string;
};

/**
 * Raw shape of a dealer lot vehicle. Standalone: owned-vehicle concepts
 * (customerId, nickname, primary) do not apply here.
 */
export type InventoryVehicle = {
	vehicleKey: string;
	vin: string;
	stockNumber: string;
	modelYear: string;
	make: string;
	model: string;
	trim: string;
	bodyStyle?: string;
	productState: 'NEW' | 'USED' | 'REFURBISHED' | 'CERTIFIED';
	inventoryStatus: InventoryStatusType;
	highlights?: InventoryHighlight[];
	/** Basis of the current asking price. Defaults to LISTING_PRICE. */
	priceBasis?: InventoryPriceChange['comparisonBasis'];
	fuelType?:
		| 'GASOLINE'
		| 'FLEX'
		| 'DIESEL'
		| 'ELECTRIC'
		| 'BIO_DIESEL'
		| 'ETHANOL'
		| 'HYDROGEN'
		| 'NATURAL_GAS'
		| 'PROPANE'
		| 'OTHER';
	driveTrain?: string;
	transmission?: string;
	engineTypeDescription?: string;
	exteriorColor?: {
		colorCode?: string;
		descColor?: string;
		marketingName?: string;
	};
	interiorColor?: {
		colorCode?: string;
		descColor?: string;
		marketingName?: string;
	};
	price?: { value: number; displayValue: string; currencyCode: string };
	primaryImageHref?: string;
	imageHrefs?: string[];
	/** Public detail page for this specific inventory vehicle. */
	listingHref?: string;
	dealer?: { dealerId: string; dealerName: string; address?: string };
	odometer?: { value: number; uom: string; display: string };
	availableDate?: string;
	features?: string[];
};

// --- Catalog (comparison) domain ---
// Provider-native shapes. Do NOT normalize to @openautoforum/standards types here;
// tool handlers translate them.

export interface CatalogModel {
	make: string;
	model: string;
	modelYear: number; // number on CatalogModel (CatalogVersion uses a string)
	bodyStyleName: string;
	headerDescription: string | null;
}

export interface CatalogVersion {
	vehicleId: number; // 15-digit int; tool handlers must serialize as String()
	uid: number;
	modelId: number;
	make: string;
	model: string;
	modelYear: string; // string on CatalogVersion (not number, intentionally)
	versionName: string;
	trimName: string;
	msrp: number | null;
	invoice: number | null;
	delivery: number | null;
	drivenWheels: string | null;
	transmissionType: string | null;
	fuelEconCity: string | null;
	fuelEconHwy: string | null;
	numberOfDoors: string | null;
	bodyStyleName: string | null;
	headerDescription: string | null;
}

export interface CatalogFeature {
	categoryId: number; // numeric category identifier
	category: string; // category display name (e.g. "Comfort & Convenience", "Engine")
	feature: string; // feature name within the category (e.g. "Adaptive cruise control")
	content: string; // feature value for this vehicle (e.g. "Standard", "Yes", "2.0L")
}

/** Features keyed by vehicleId. */
export type CatalogFeatures = Record<number, CatalogFeature[]>;
