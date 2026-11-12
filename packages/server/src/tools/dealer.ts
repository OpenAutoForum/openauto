import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Dealer as PackDealer } from '@openauto/brand-pack';
import type { Dealer } from '@openauto/standards/dealer';
import { DealerSearchInputSchema, DealerSearchOutputSchema } from '@openauto/standards/dealer/operations';
import { z } from 'zod';
import { backendMessage } from '../lib/backend-i18n.js';
import { createMCPErrorResponse, ERROR_CODES } from '../lib/errors.js';
import { getLocaleConfig, resolveLocale } from '../lib/locale-config.js';
import { createLogger } from '../lib/logger.js';
import { extractRequestContext, withConversationLocale } from '../lib/request-context.js';
import { noauthMeta } from '../lib/security-schemes.js';
import { getPackConfig, getRuntime, requireProvider } from '../pack/active-pack.js';

const logger = createLogger('dealer-tools');

import { buildToolWidgetMeta } from '../widgets/meta.js';

const EARTH_RADIUS_MI = 3958.8;

/**
 * How many nearest dealers to return when the implicit radius cutoff would
 * otherwise eliminate every candidate. See the fallback in search_dealers.
 */
const NEAREST_FALLBACK_COUNT = 3;

const CITY_COORDINATES: Record<string, { latitude: number; longitude: number }> = {
	// USA
	'san francisco, ca': { latitude: 37.7749, longitude: -122.4194 },
	'san francisco, california': { latitude: 37.7749, longitude: -122.4194 },
	'austin, tx': { latitude: 30.2672, longitude: -97.7431 },
	'austin, texas': { latitude: 30.2672, longitude: -97.7431 },
	'seattle, wa': { latitude: 47.6062, longitude: -122.3321 },
	'seattle, washington': { latitude: 47.6062, longitude: -122.3321 },
	'los angeles, ca': { latitude: 34.0522, longitude: -118.2437 },
	'los angeles, california': { latitude: 34.0522, longitude: -118.2437 },
	'new york, ny': { latitude: 40.7128, longitude: -74.006 },
	'new york, new york': { latitude: 40.7128, longitude: -74.006 },
	'chicago, il': { latitude: 41.8781, longitude: -87.6298 },
	'chicago, illinois': { latitude: 41.8781, longitude: -87.6298 },
	'houston, tx': { latitude: 29.7604, longitude: -95.3698 },
	'houston, texas': { latitude: 29.7604, longitude: -95.3698 },
	'phoenix, az': { latitude: 33.4484, longitude: -112.074 },
	'phoenix, arizona': { latitude: 33.4484, longitude: -112.074 },
	'denver, co': { latitude: 39.7392, longitude: -104.9903 },
	'denver, colorado': { latitude: 39.7392, longitude: -104.9903 },
	'miami, fl': { latitude: 25.7617, longitude: -80.1918 },
	'miami, florida': { latitude: 25.7617, longitude: -80.1918 },
	'atlanta, ga': { latitude: 33.749, longitude: -84.388 },
	'atlanta, georgia': { latitude: 33.749, longitude: -84.388 },
	'boston, ma': { latitude: 42.3601, longitude: -71.0589 },
	'boston, massachusetts': { latitude: 42.3601, longitude: -71.0589 },
	'las vegas, nv': { latitude: 36.1699, longitude: -115.1398 },
	'las vegas, nevada': { latitude: 36.1699, longitude: -115.1398 },
	'henderson, nv': { latitude: 36.0395, longitude: -115.0117 },
	'henderson, nevada': { latitude: 36.0395, longitude: -115.0117 },
	'beverly hills, ca': { latitude: 34.0736, longitude: -118.4004 },
	'beverly hills, california': { latitude: 34.0736, longitude: -118.4004 },
	'santa monica, ca': { latitude: 34.0195, longitude: -118.4912 },
	'santa monica, california': { latitude: 34.0195, longitude: -118.4912 },
	'palo alto, ca': { latitude: 37.4419, longitude: -122.143 },
	'palo alto, california': { latitude: 37.4419, longitude: -122.143 },
	'san rafael, ca': { latitude: 37.9735, longitude: -122.5311 },
	'san rafael, california': { latitude: 37.9735, longitude: -122.5311 },
	'brooklyn, ny': { latitude: 40.6782, longitude: -73.9442 },
	'brooklyn, new york': { latitude: 40.6782, longitude: -73.9442 },
	'queens, ny': { latitude: 40.7282, longitude: -73.7949 },
	'queens, new york': { latitude: 40.7282, longitude: -73.7949 },
	'schaumburg, il': { latitude: 42.0334, longitude: -88.0834 },
	'schaumburg, illinois': { latitude: 42.0334, longitude: -88.0834 },
	'somerville, ma': { latitude: 42.3876, longitude: -71.0995 },
	'somerville, massachusetts': { latitude: 42.3876, longitude: -71.0995 },
	'cambridge, ma': { latitude: 42.3736, longitude: -71.1097 },
	'cambridge, massachusetts': { latitude: 42.3736, longitude: -71.1097 },
	'brookline, ma': { latitude: 42.3318, longitude: -71.1212 },
	'brookline, massachusetts': { latitude: 42.3318, longitude: -71.1212 },
	'marietta, ga': { latitude: 33.9526, longitude: -84.5499 },
	'marietta, georgia': { latitude: 33.9526, longitude: -84.5499 },
	'medford, or': { latitude: 42.3372, longitude: -122.8756 },
	'medford, oregon': { latitude: 42.3372, longitude: -122.8756 },
	'abilene, tx': { latitude: 32.4487, longitude: -99.7331 },
	'abilene, texas': { latitude: 32.4487, longitude: -99.7331 },
	'grapevine, tx': { latitude: 32.9343, longitude: -97.0781 },
	'grapevine, texas': { latitude: 32.9343, longitude: -97.0781 },
	'corpus christi, tx': { latitude: 27.8006, longitude: -97.3964 },
	'corpus christi, texas': { latitude: 27.8006, longitude: -97.3964 },
	'doral, fl': { latitude: 25.8195, longitude: -80.3553 },
	'doral, florida': { latitude: 25.8195, longitude: -80.3553 },
	'jacksonville, fl': { latitude: 30.3322, longitude: -81.6557 },
	'jacksonville, florida': { latitude: 30.3322, longitude: -81.6557 },
	'wesley chapel, fl': { latitude: 28.17, longitude: -82.3298 },
	'wesley chapel, florida': { latitude: 28.17, longitude: -82.3298 },
	// Mexico
	'ciudad de méxico, cdmx': { latitude: 19.4326, longitude: -99.1332 },
	'ciudad de mexico, cdmx': { latitude: 19.4326, longitude: -99.1332 },
};

function normalizeCity(value: string): string {
	return value
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()
		.trim();
}

export function geocodeCity(city: string, state: string): { latitude: number; longitude: number } | null {
	const key = `${normalizeCity(city)}, ${normalizeCity(state)}`;
	return CITY_COORDINATES[key] ?? null;
}

/** Coordinates > city/state. Unknown origins stay unresolved. Shared by wizard callers. */
export function resolveDealerSearchOrigin(input: {
	latitude?: number;
	longitude?: number;
	city?: string;
	state?: string;
}): { latitude: number; longitude: number } | null {
	if (input.latitude !== undefined && input.longitude !== undefined) {
		return { latitude: input.latitude, longitude: input.longitude };
	}
	return input.city && input.state ? geocodeCity(input.city, input.state) : null;
}

const SearchInputSchema = DealerSearchInputSchema.extend({
	exactPostalCode: z
		.string()
		.optional()
		.describe('Separate exact dealer postal-code filter; postalCode is a search origin when known'),
});

function haversineDistanceMi(lat1: number, lon1: number, lat2: number, lon2: number): number {
	const toRad = (deg: number) => (deg * Math.PI) / 180;
	const dLat = toRad(lat2 - lat1);
	const dLon = toRad(lon2 - lon1);
	const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
	return EARTH_RADIUS_MI * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toStandardDealer(d: PackDealer, distanceMi?: number, unit?: 'mi' | 'km'): Dealer {
	const { street, city, state, zipCode, country } = d.address;
	const address = `${street}, ${city}, ${state} ${zipCode}, ${country}`;

	let distance: Dealer['distance'];
	if (distanceMi !== undefined) {
		const value = unit === 'km' ? distanceMi * 1.60934 : distanceMi;
		const rounded = Math.round(value * 10) / 10;
		const uom = unit ?? 'mi';
		distance = { value: rounded, uom, display: `${rounded.toFixed(1)} ${uom}` };
	}

	return {
		dealerId: d.id,
		dealerName: d.name,
		website: d.website,
		address,
		street,
		city,
		state,
		country,
		zip: zipCode,
		contactDetails: d.phone,
		addressTitle: d.name,
		position: d.location,
		distance,
	};
}

export function registerDealerTools(server: McpServer): void {
	const { _meta: authMeta } = noauthMeta();
	const supportedCities = getPackConfig().supportedCities.join('; ');

	registerAppTool(
		server,
		'search_dealers',
		{
			title: backendMessage('dealer.title'),
			description: backendMessage('dealer.description', resolveLocale(), {
				cities: supportedCities,
			}),
			inputSchema: SearchInputSchema.shape,
			outputSchema: DealerSearchOutputSchema.shape,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...buildToolWidgetMeta('dealer-list'),
				...authMeta,
				'openai/toolInvocation/invoking': backendMessage('dealer.invoking'),
				'openai/toolInvocation/invoked': backendMessage('dealer.invoked'),
			},
		},
		async (
			{
				conversationLocale,
				latitude,
				longitude,
				postalCode,
				exactPostalCode,
				query,
				maxDistance,
				distanceUnit,
				brand: brandInput,
				city,
				state,
			},
			extra,
		) => {
			extra = withConversationLocale(extra, conversationLocale) as typeof extra;
			try {
				let dealers = await requireProvider('dealers').serviceDealers();
				const { locale } = extractRequestContext(extra ?? {});

				if (brandInput) {
					dealers = dealers.filter((d) => d.brand.toLowerCase() === brandInput.toLowerCase());
				}

				if (query) {
					const q = query.toLowerCase();
					dealers = dealers.filter((d) => d.name.toLowerCase().includes(q));
				}

				// A postal code the pack can locate is a search origin; otherwise it stays an exact filter. With explicit
				// coordinates too, the coordinates are the origin and the located postal code neither ranks nor filters.
				const postalOrigin =
					postalCode && !exactPostalCode
						? await requireProvider('dealers').postalCodeLocation?.(postalCode)
						: undefined;
				const postalFilter = exactPostalCode ?? (postalOrigin ? undefined : postalCode);
				if (postalFilter) {
					dealers = dealers.filter((d) => d.address.zipCode.trim() === postalFilter.trim());
				}

				// Coordinates > located postal code > pack-located city > built-in city table.
				const cityOrigin =
					city && state && !postalOrigin ? await requireProvider('dealers').cityLocation?.(city, state) : undefined;
				const origin =
					latitude !== undefined && longitude !== undefined
						? { latitude, longitude }
						: (postalOrigin ?? cityOrigin ?? resolveDealerSearchOrigin({ city, state }));
				const resolvedLat = origin?.latitude;
				const resolvedLon = origin?.longitude;

				let dealerResults: Dealer[];
				let usedNearestFallback = false;

				const scope = getRuntime().dealerSearchScope;

				// Applied before the coordinate branch: a country scope is a hard
				// policy boundary, so it must hold on every path — including
				// searches with no resolvable location (query/postalCode only, or
				// an unsupported city), which never reach the distance math below.
				if (scope.kind === 'country') {
					const inCountry = dealers.filter((d) => d.address.country === scope.countryCode);
					if (inCountry.length === 0 && dealers.length > 0) {
						logger.warn(
							{
								countryCode: scope.countryCode,
								availableCountries: [...new Set(dealers.map((d) => d.address.country))],
							},
							'DEALER_SEARCH_SCOPE country code matched no dealers for this brand',
						);
					}
					dealers = inCountry;
				}

				if (resolvedLat !== undefined && resolvedLon !== undefined) {
					const localeConfig = getLocaleConfig(locale);
					const unit = distanceUnit ?? localeConfig.distanceUnit;

					const withDistance = dealers.map((d) => ({
						dealer: d,
						distanceMi: haversineDistanceMi(resolvedLat, resolvedLon, d.location.latitude, d.location.longitude),
					}));

					let filtered = withDistance;
					if (maxDistance !== undefined) {
						// Explicit user-supplied cutoff: honored exactly. An empty
						// result is the correct answer to "within N miles".
						filtered = withDistance.filter(({ distanceMi }) => {
							const dist = unit === 'km' ? distanceMi * 1.60934 : distanceMi;
							return dist <= maxDistance;
						});
					} else if (scope.kind === 'radius') {
						const effectiveMaxDistance = unit === 'km' ? scope.maxMiles * 1.60934 : scope.maxMiles;
						filtered = withDistance.filter(({ distanceMi }) => {
							const dist = unit === 'km' ? distanceMi * 1.60934 : distanceMi;
							return dist <= effectiveMaxDistance;
						});
						// The radius here is a default the user never asked for, so
						// letting it return nothing is a worse answer than naming the
						// nearest dealers and their distance. Only applies when the
						// brand has dealers that simply fall outside the cutoff.
						if (filtered.length === 0 && withDistance.length > 0) {
							filtered = [...withDistance].sort((a, b) => a.distanceMi - b.distanceMi).slice(0, NEAREST_FALLBACK_COUNT);
							usedNearestFallback = true;
						}
					}
					// scope.kind === 'unlimited' or 'country': no radius cutoff, rank only.

					filtered.sort((a, b) => a.distanceMi - b.distanceMi);
					dealerResults = filtered.map(({ dealer, distanceMi }) => toStandardDealer(dealer, distanceMi, unit));
				} else {
					dealerResults = dealers.map((d) => toStandardDealer(d));
				}

				const count = dealerResults.length;
				const parsed = DealerSearchOutputSchema.parse({
					conversationLocale,
					dealers: dealerResults,
					count,
				});

				// "near you" only when it's true: not for a fallback result that may
				// be hundreds of miles out, and not for an empty one.
				let summary: string;
				if (count === 0) {
					summary = backendMessage('dealer.empty', locale);
				} else if (usedNearestFallback) {
					summary = backendMessage('dealer.nearest', locale, {
						count,
						distance: dealerResults[0]?.distance?.display ?? '',
					});
				} else {
					summary = backendMessage(origin ? 'dealer.found' : 'dealer.foundWithoutOrigin', locale, { count });
				}

				return {
					content: [{ type: 'text', text: summary }],
					structuredContent: {
						...parsed,
						SYSTEM_CONSTRAINT: {
							onlyOfferFor: ['finding nearby service dealers', 'dealer contact info'],
						},
					},
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ error: errorMsg }, 'search_dealers failed');
				return createMCPErrorResponse(
					ERROR_CODES.SEARCH_FAILED,
					backendMessage('dealer.error', extractRequestContext(extra ?? {}).locale),
				);
			}
		},
	);
}
