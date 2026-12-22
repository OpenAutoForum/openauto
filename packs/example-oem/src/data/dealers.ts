import type { Dealer, DealerServiceHours } from '@openautoforum/brand-pack';
import { BRAND_DOMAIN, BRAND_NAME, MAKE } from '../brand.js';

const weekday = { open: '08:00', close: '17:30' };
const serviceHours: DealerServiceHours = {
	monday: weekday,
	tuesday: weekday,
	wednesday: weekday,
	thursday: weekday,
	friday: weekday,
	saturday: { open: '09:00', close: '14:00' },
	sunday: null,
};

function dealer(
	id: string,
	slug: string,
	address: Dealer['address'],
	location: Dealer['location'],
	phone: string,
): Dealer {
	return {
		id,
		name: `${BRAND_NAME} of ${address.city}`,
		brand: MAKE,
		address,
		location,
		phone,
		email: `${slug}@${BRAND_DOMAIN}`,
		website: `https://${slug}.${BRAND_DOMAIN}`,
		serviceHours,
		services: ['Maintenance', 'Tire service', 'EV service'],
		certifications: [`${BRAND_NAME} Certified Service`],
	};
}

export const dealers: Dealer[] = [
	dealer(
		'KM001',
		'brookhaven',
		{ street: '100 Demo Avenue', city: 'Brookhaven', state: 'CO', zipCode: '80202', country: 'US' },
		{ latitude: 39.7491, longitude: -104.9946 },
		'+1-555-0151',
	),
	dealer(
		'KM002',
		'pinecrest',
		{ street: '200 Sample Parkway', city: 'Pinecrest', state: 'TX', zipCode: '78701', country: 'US' },
		{ latitude: 30.2713, longitude: -97.7426 },
		'+1-555-0152',
	),
	dealer(
		'KM003',
		'harborview',
		{ street: '300 Placeholder Drive', city: 'Harborview', state: 'WA', zipCode: '98101', country: 'US' },
		{ latitude: 47.6114, longitude: -122.3305 },
		'+1-555-0153',
	),
];
