import type { SearchInput } from '../types/inventory.js';

export type SearchOverrides = Partial<{
	zipCode: string;
	latitude: number;
	longitude: number;
	make: string;
	makes: string[];
	sortDirection: 'ASC' | 'DESC' | undefined;
	model: string;
	trim: string | undefined;
	bodyStyle: string | undefined;
	productState: string;
	radiusMiles: number;
	priceMax: number | undefined;
	sort: string;
}>;

/** Change only the selected control; retain every other criterion from the original request. */
export function updateSearchRequest(current: SearchInput, overrides: SearchOverrides): SearchInput {
	const request = { ...current };
	const mapping = {
		zipCode: 'postalCode',
		latitude: 'latitude',
		longitude: 'longitude',
		radiusMiles: 'maxDistance',
		priceMax: 'maxPrice',
		sort: 'sortBy',
		sortDirection: 'sortDirection',
	} as const;
	for (const [control, field] of Object.entries(mapping)) {
		if (control in overrides) {
			Object.assign(request, {
				[field]: overrides[control as keyof typeof mapping],
			});
		}
	}
	const arrayMapping = {
		make: 'makes',
		model: 'models',
		trim: 'trims',
		bodyStyle: 'bodyStyles',
		productState: 'productStates',
	} as const;
	for (const [control, field] of Object.entries(arrayMapping)) {
		if (control in overrides) {
			const value = overrides[control as keyof typeof arrayMapping];
			request[field] = value ? [value] : undefined;
		}
	}
	if ('makes' in overrides) request.makes = overrides.makes?.length ? overrides.makes : undefined;
	return Object.fromEntries(Object.entries(request).filter(([, value]) => value !== undefined));
}

/** Clear inventory criteria while retaining the user's location and distance scope. */
export function clearInventoryCriteria(current: SearchInput): SearchInput {
	const { latitude, longitude, postalCode, maxDistance, distanceUnit } = current;
	return Object.fromEntries(
		Object.entries({
			latitude,
			longitude,
			postalCode,
			maxDistance,
			distanceUnit,
		}).filter(([, value]) => value !== undefined),
	);
}
