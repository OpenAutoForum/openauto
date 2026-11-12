/** Shared server locale resolution. Language is independent of an explicit brand market. */
import { getPackConfig, getRuntime, hasActivePack } from '../pack/active-pack.js';

import {
	getLocaleConfig as getSharedLocaleConfig,
	type LocaleBrandSettings,
	type LocaleConfig,
	type MarketConfig,
	normalizeLocale,
	type SupportedLocale,
} from './locale-shared.js';

export type { LocaleBrandSettings, LocaleConfig, MarketConfig, SupportedLocale } from './locale-shared.js';
export { normalizeLocale } from './locale-shared.js';

function configuredBrand(): LocaleBrandSettings {
	// Pure helpers/test clients may run without an active pack.
	if (!hasActivePack()) return {};
	const { defaultLocale, market } = getPackConfig();
	return { defaultLocale, market };
}

/** Forced runtime override > host > pack default > English. */
export function resolveLocale(hostLocale?: unknown, brand: LocaleBrandSettings = configuredBrand()): SupportedLocale {
	return (
		normalizeLocale(hasActivePack() ? getRuntime().locale : undefined) ??
		normalizeLocale(hostLocale) ??
		normalizeLocale(brand.defaultLocale) ??
		'en-US'
	);
}

/** Server formatting defaults include the active pack's market. */
export function getLocaleConfig(locale: string, brand: LocaleBrandSettings = configuredBrand()): LocaleConfig {
	return getSharedLocaleConfig(locale, brand);
}

/** Explicit fixture/provider measure context; never reinterpret an odometer by language. */
export function getMarketConfig(
	locale: string = resolveLocale(),
	brand: LocaleBrandSettings = configuredBrand(),
): MarketConfig {
	if (brand.market) return brand.market;
	const config = getLocaleConfig(locale, brand);
	return {
		country: config.currency === 'BRL' ? 'BR' : config.currency === 'MXN' ? 'MX' : 'US',
		currency: config.currency,
		distanceUnit: config.distanceUnit,
		// Legacy fixtures are recorded in miles even when their UI language changes.
		odometerUnit: 'mi',
		timezone:
			config.currency === 'BRL'
				? 'America/Sao_Paulo'
				: config.currency === 'MXN'
					? 'America/Mexico_City'
					: 'America/New_York',
	};
}
