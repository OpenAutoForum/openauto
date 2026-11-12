import type { InventorySearchInput } from '@openauto/standards/vehicle/operations';
import zipcodes from 'zipcodes';
import { requireProvider } from '../pack/active-pack.js';
import { createLogger } from './logger.js';
import { getUserId } from './request-context.js';

const logger = createLogger('inventory-location');

interface InventoryLocation {
	latitude: number;
	longitude: number;
	source: 'coordinates' | 'postalCode' | 'customerProfile' | 'userLocation';
	postalCode?: string;
}

/** Explicit location wins; a signed-in customer's address takes precedence over host estimates. */
export async function resolveInventoryLocation(
	input: InventorySearchInput,
	extra: Record<string, unknown>,
): Promise<InventoryLocation | undefined> {
	if (input.latitude != null && input.longitude != null) {
		return {
			latitude: input.latitude,
			longitude: input.longitude,
			source: 'coordinates',
		};
	}

	if (input.postalCode) {
		const zip = zipcodes.lookup(input.postalCode);
		if (zip) {
			return {
				latitude: zip.latitude,
				longitude: zip.longitude,
				source: 'postalCode',
			};
		}
	}

	const userId = getUserId(extra);
	if (!input.postalCode && userId) {
		try {
			const address = (await requireProvider('customers').findById(userId))?.address;
			// zipcodes contains US ZIPs; do not interpret another country's postal code as a US ZIP.
			if (address?.country.toUpperCase() === 'US' && address.zipCode) {
				const zip = zipcodes.lookup(address.zipCode);
				if (zip) {
					return {
						latitude: zip.latitude,
						longitude: zip.longitude,
						source: 'customerProfile',
						postalCode: address.zipCode,
					};
				}
			}
		} catch {
			// Optional personalization must not prevent anonymous inventory browsing.
			logger.warn('Customer location unavailable; falling back to host location');
		}
	}

	const meta = extra._meta as Record<string, unknown> | undefined;
	const location = meta?.['openai/userLocation'] as { latitude?: number; longitude?: number } | undefined;
	if (location?.latitude != null && location.longitude != null) {
		return {
			latitude: location.latitude,
			longitude: location.longitude,
			source: 'userLocation',
		};
	}
	return undefined;
}
