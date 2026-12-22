import {
	type BrandPack,
	type CatalogModel,
	type CatalogVersion,
	type Customer,
	type Dealer,
	type DealerServiceHours,
	defineBrandPack,
	fromData,
	type InventoryVehicle,
	type VehicleWithEngine,
} from '@openautoforum/brand-pack';

// All data below is invented demo data for tests: fictional names, places and example.com contacts.

const weekdayHours = { open: '08:00', close: '17:00' };
const serviceHours: DealerServiceHours = {
	monday: weekdayHours,
	tuesday: weekdayHours,
	wednesday: weekdayHours,
	thursday: weekdayHours,
	friday: weekdayHours,
	saturday: { open: '09:00', close: '13:00' },
	sunday: null,
};

const customers: Customer[] = [
	{
		id: 'cust-test-001',
		firstName: 'Taylor',
		lastName: 'Morgan',
		email: 'taylor.morgan@example.com',
		phone: '+1-555-0101',
		address: { street: '100 Sample Street', city: 'Springfield', state: 'NY', zipCode: '10001', country: 'US' },
		preferredDealerId: 'TD001',
		preferredContactChannel: 'EMAIL',
		timezone: 'America/New_York',
	},
	{
		id: 'cust-test-002',
		firstName: 'Riley',
		lastName: 'Quinn',
		email: 'riley.quinn@example.com',
		phone: '+1-555-0102',
		address: { street: '200 Placeholder Avenue', city: 'Rivertown', state: 'CA', zipCode: '94105', country: 'US' },
		preferredDealerId: 'TD002',
		preferredContactChannel: 'SMS',
		timezone: 'America/Los_Angeles',
	},
];

const vehicles: VehicleWithEngine[] = [
	{
		vin: 'TESTVIN0000000001',
		customerId: 'cust-test-001',
		make: 'Example Motors',
		model: 'Kestrix',
		year: 2022,
		trim: 'Touring',
		color: 'Silver',
		odometer: 24100,
		nickname: 'Daily driver',
		primary: true,
		engineType: 'gas',
	},
	{
		vin: 'TESTVIN0000000003',
		customerId: 'cust-test-001',
		make: 'Example Motors',
		model: 'Kestrix',
		year: 2020,
		trim: 'Sport',
		color: 'Black',
		odometer: 61800,
		nickname: null,
		primary: false,
		engineType: 'gas',
	},
	{
		vin: 'TESTVIN0000000002',
		customerId: 'cust-test-002',
		make: 'Example Motors',
		model: 'Lumora One',
		year: 2024,
		trim: 'Long Range',
		color: 'Blue',
		odometer: 8200,
		nickname: null,
		primary: true,
		engineType: 'electric',
	},
];

const usDealers: Dealer[] = [
	{
		id: 'TD001',
		name: 'Springfield Example Motors',
		brand: 'Example Motors',
		address: { street: '1 Demo Plaza', city: 'Springfield', state: 'NY', zipCode: '10001', country: 'US' },
		location: { latitude: 40.7506, longitude: -73.9972 },
		phone: '+1-555-0110',
		email: 'springfield@example.com',
		website: 'https://springfield.example.com',
		serviceHours,
	},
	{
		id: 'TD002',
		name: 'Rivertown Example Motors',
		brand: 'Example Motors',
		address: { street: '2 Sample Boulevard', city: 'Rivertown', state: 'CA', zipCode: '94105', country: 'US' },
		location: { latitude: 37.7898, longitude: -122.3942 },
		phone: '+1-555-0120',
		email: 'rivertown@example.com',
		website: 'https://rivertown.example.com',
		serviceHours,
	},
];

// Non-US dealer of another make: exercises country scope and brand filtering. Not an inventory seller.
const northgateDealer: Dealer = {
	id: 'TD003',
	name: 'Northgate Sample Auto',
	brand: 'Sample Auto',
	address: { street: '3 Placeholder Road', city: 'Northgate', state: 'ON', zipCode: 'M5V 2T6', country: 'CA' },
	location: { latitude: 43.6426, longitude: -79.3871 },
	phone: '+1-555-0130',
	email: 'northgate@example.com',
	serviceHours,
};

const dealers: Dealer[] = [...usDealers, northgateDealer];

function inventoryVehicle(
	n: number,
	overrides: Partial<InventoryVehicle> & Pick<InventoryVehicle, 'model' | 'trim'>,
): InventoryVehicle {
	const dealer = usDealers[n % usDealers.length];
	const value = 30000 + n * 1500;
	return {
		vehicleKey: `test-inv-${String(n).padStart(3, '0')}`,
		vin: `TESTINV000000${String(n).padStart(4, '0')}`,
		stockNumber: `STK-${String(n).padStart(4, '0')}`,
		modelYear: '2025',
		make: 'Example Motors',
		productState: 'NEW',
		inventoryStatus: 'ON_DEALER_LOT',
		price: { value, displayValue: `$${value.toLocaleString('en-US')}`, currencyCode: 'USD' },
		primaryImageHref: `https://images.example.com/inventory/${n}.jpg`,
		listingHref: `https://listings.example.com/vehicles/test-inv-${n}`,
		dealer: { dealerId: dealer.id, dealerName: dealer.name },
		...overrides,
	};
}

const inventory: InventoryVehicle[] = [
	inventoryVehicle(1, { model: 'Kestrix', trim: 'Touring', bodyStyle: 'SUV', fuelType: 'GASOLINE' }),
	inventoryVehicle(2, { model: 'Lumora One', trim: 'Long Range', bodyStyle: 'Sedan', fuelType: 'ELECTRIC' }),
	inventoryVehicle(3, {
		model: 'Kestrix',
		trim: 'Sport',
		bodyStyle: 'SUV',
		productState: 'USED',
		modelYear: '2023',
		fuelType: 'GASOLINE',
		odometer: { value: 18000, uom: 'mi', display: '18,000 mi' },
	}),
];

const catalogModels: CatalogModel[] = [
	{
		make: 'Example Motors',
		model: 'Kestrix',
		modelYear: 2025,
		bodyStyleName: 'SUV',
		headerDescription: 'Mid-size SUV',
	},
	{
		make: 'Example Motors',
		model: 'Lumora One',
		modelYear: 2025,
		bodyStyleName: 'Sedan',
		headerDescription: 'Electric sedan',
	},
];

function catalogVersion(
	vehicleId: number,
	modelId: number,
	model: string,
	versionName: string,
	msrp: number,
	bodyStyleName: string,
): CatalogVersion {
	return {
		vehicleId,
		uid: vehicleId,
		modelId,
		make: 'Example Motors',
		model,
		modelYear: '2025',
		versionName,
		trimName: versionName,
		msrp,
		invoice: null,
		delivery: 1200,
		drivenWheels: 'AWD',
		transmissionType: 'Automatic',
		fuelEconCity: null,
		fuelEconHwy: null,
		numberOfDoors: '4',
		bodyStyleName,
		headerDescription: null,
	};
}

const catalogVersions: CatalogVersion[] = [
	catalogVersion(100000000000001, 1, 'Kestrix', 'Touring', 38000, 'SUV'),
	catalogVersion(100000000000002, 1, 'Kestrix', 'Sport', 41000, 'SUV'),
	catalogVersion(100000000000003, 2, 'Lumora One', 'Long Range', 47000, 'Sedan'),
];

const featuresEn = Object.fromEntries(
	catalogVersions.map((v) => [
		v.vehicleId,
		[
			{ categoryId: 1, category: 'Safety', feature: 'Adaptive cruise control', content: 'Standard' },
			{
				categoryId: 2,
				category: 'Comfort',
				feature: 'Heated seats',
				content: v.trimName === 'Sport' ? 'Optional' : 'Standard',
			},
		],
	]),
);

const featuresPt = Object.fromEntries(
	catalogVersions.map((v) => [
		v.vehicleId,
		[
			{ categoryId: 1, category: 'Seguranca', feature: 'Piloto automatico adaptativo', content: 'Padrao' },
			{
				categoryId: 2,
				category: 'Conforto',
				feature: 'Bancos aquecidos',
				content: v.trimName === 'Sport' ? 'Opcional' : 'Padrao',
			},
		],
	]),
);

export const testPack: BrandPack = defineBrandPack({
	apiVersion: 1,
	config: {
		id: 'testmotors',
		name: 'Example Motors',
		kind: 'oem',
		modules: ['serviceScheduler', 'inventory', 'productComparison'],
		defaultLocale: 'en-US',
		locales: ['en-US', 'pt-BR'],
		market: { country: 'US', currency: 'USD', distanceUnit: 'mi', odometerUnit: 'mi', timezone: 'America/New_York' },
		supportedCities: ['Springfield', 'Rivertown'],
		imageOrigins: ['https://images.example.com'],
		server: {
			name: 'testmotors-open-auto',
			title: 'Example Motors Assistant',
			description: 'Demo assistant for the neutral test pack',
		},
		notices: {
			simulatedInventory: {
				'en-US': 'Fictional demo stock with invented prices',
				'pt-BR': 'Estoque ficticio de demonstracao com precos inventados',
			},
		},
		policy: {
			productCatalogConstraint: {
				catalogIsInventory: false,
				demoData: true,
				inventoryNotice: 'Fictional demo catalog. Confirm stock with search_inventory.',
			},
			applyCatalogConstraintToInventory: false,
			inventoryPriceType: 'byProductState',
			instructions: {
				all: 'TEST-POLICY-ALL: this is invented demo data.',
				inventory: 'TEST-POLICY-INVENTORY: use returned listing keys.',
				serviceScheduler: 'TEST-POLICY-SCHEDULER: bookings are simulated.',
				productComparison: 'TEST-POLICY-COMPARISON: catalog is not stock.',
			},
		},
		theme: { primaryColor: '#112233', accentColor: '#445566', css: { light: {}, dark: {} } },
	},
	providers: fromData(
		{
			customers,
			vehicles,
			dealers,
			inventorySellers: usDealers,
			inventory,
			catalog: {
				models: catalogModels,
				versions: catalogVersions,
				imageUrls: Object.fromEntries(
					catalogVersions.map((v) => [v.vehicleId, `https://images.example.com/catalog/${v.vehicleId}.jpg`]),
				),
				features: { 'en-US': featuresEn, 'pt-BR': featuresPt },
			},
		},
		{ defaultLocale: 'en-US' },
	),
});
