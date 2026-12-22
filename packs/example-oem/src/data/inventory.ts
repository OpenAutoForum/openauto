import type { InventoryVehicle } from '@openautoforum/brand-pack';
import { BRAND_DOMAIN, MAKE } from '../brand.js';
import { dealers } from './dealers.js';
import { modelImagePath } from './images.js';

type Spec = Pick<InventoryVehicle, 'model' | 'trim' | 'bodyStyle' | 'fuelType' | 'driveTrain' | 'transmission'> & {
	engineTypeDescription: string;
	msrp: number;
};

const strata = { model: 'Strata', bodyStyle: 'SUV', fuelType: 'GASOLINE', transmission: '8-speed automatic' } as const;
const corvane = { model: 'Corvane', bodyStyle: 'Sedan', fuelType: 'GASOLINE', transmission: 'CVT' } as const;
const ridgeback = {
	model: 'Ridgeback',
	bodyStyle: 'Pickup',
	fuelType: 'GASOLINE',
	transmission: '8-speed automatic',
} as const;
const nimbus = { model: 'Nimbus EV', bodyStyle: 'SUV', fuelType: 'ELECTRIC', transmission: 'Single-speed' } as const;

const specs: Spec[] = [
	{ ...strata, trim: 'Core', driveTrain: 'FWD', engineTypeDescription: '2.0L turbo 4-cylinder', msrp: 31900 },
	{ ...strata, trim: 'Sport', driveTrain: 'AWD', engineTypeDescription: '2.0L turbo 4-cylinder', msrp: 34900 },
	{ ...strata, trim: 'Summit', driveTrain: 'AWD', engineTypeDescription: '2.0L turbo 4-cylinder', msrp: 39900 },
	{ ...corvane, trim: 'Base', driveTrain: 'FWD', engineTypeDescription: '1.8L 4-cylinder', msrp: 26500 },
	{ ...corvane, trim: 'Touring', driveTrain: 'FWD', engineTypeDescription: '1.8L 4-cylinder', msrp: 29900 },
	{ ...ridgeback, trim: 'Work', driveTrain: '4WD', engineTypeDescription: '3.0L V6', msrp: 36500 },
	{ ...ridgeback, trim: 'Trail', driveTrain: '4WD', engineTypeDescription: '3.0L V6', msrp: 42900 },
	{ ...nimbus, trim: 'Standard Range', driveTrain: 'FWD', engineTypeDescription: 'Single electric motor', msrp: 42900 },
	{ ...nimbus, trim: 'Long Range', driveTrain: 'AWD', engineTypeDescription: 'Dual electric motors', msrp: 48900 },
];

const colors = ['Pearl White', 'Slate Gray', 'Midnight Blue', 'Canyon Red', 'Glacier White', 'Obsidian Black'];

// [spec index, dealer index, model year, condition, odometer miles]
const lots: [number, number, number, InventoryVehicle['productState'], number?][] = [
	[0, 0, 2025, 'NEW'],
	[1, 0, 2025, 'NEW'],
	[2, 1, 2025, 'NEW'],
	[3, 2, 2025, 'NEW'],
	[4, 0, 2025, 'NEW'],
	[5, 1, 2025, 'NEW'],
	[6, 2, 2025, 'NEW'],
	[7, 0, 2025, 'NEW'],
	[8, 1, 2025, 'NEW'],
	[8, 2, 2025, 'NEW'],
	[1, 1, 2023, 'USED', 21400],
	[4, 2, 2022, 'CERTIFIED', 33800],
	[6, 0, 2023, 'CERTIFIED', 26100],
	[7, 2, 2023, 'USED', 14700],
];

const resaleFactor = { NEW: 1, USED: 0.72, CERTIFIED: 0.8, REFURBISHED: 0.75 } as const;

export const inventory: InventoryVehicle[] = lots.map(([specIndex, dealerIndex, year, state, miles], i) => {
	const n = i + 1;
	const spec = specs[specIndex];
	const dealer = dealers[dealerIndex];
	const value = Math.round((spec.msrp * resaleFactor[state]) / 100) * 100;
	const vehicleKey = `km-inv-${String(n).padStart(3, '0')}`;
	const color = colors[i % colors.length];
	return {
		vehicleKey,
		vin: `KM1X${String(n).padStart(13, '0')}`,
		stockNumber: `KM-${1000 + n}`,
		modelYear: String(year),
		make: MAKE,
		model: spec.model,
		trim: spec.trim,
		bodyStyle: spec.bodyStyle,
		productState: state,
		inventoryStatus: 'ON_DEALER_LOT',
		fuelType: spec.fuelType,
		driveTrain: spec.driveTrain,
		transmission: spec.transmission,
		engineTypeDescription: spec.engineTypeDescription,
		exteriorColor: { descColor: color, marketingName: color },
		interiorColor: { descColor: 'Charcoal', marketingName: 'Charcoal' },
		price: { value, displayValue: `$${value.toLocaleString('en-US')}`, currencyCode: 'USD' },
		primaryImageHref: modelImagePath(spec.model),
		listingHref: `https://${BRAND_DOMAIN}/inventory/${vehicleKey}`,
		dealer: {
			dealerId: dealer.id,
			dealerName: dealer.name,
			address: `${dealer.address.street}, ${dealer.address.city}, ${dealer.address.state} ${dealer.address.zipCode}`,
		},
		...(miles !== undefined && {
			odometer: { value: miles, uom: 'mi', display: `${miles.toLocaleString('en-US')} mi` },
		}),
	};
});
