/** Pure locale types and formatting shared by the server and browser widgets. */
import { localeLanguage, type SupportedLanguage } from '@openautoforum/brand-pack/locales';

export type SupportedLocale = 'en-US' | 'es-MX' | 'pt-BR';

/** One message/formatter locale per language in @openautoforum/brand-pack's SUPPORTED_LANGUAGES. */
const LOCALE_BY_LANGUAGE: Record<SupportedLanguage, SupportedLocale> = { en: 'en-US', es: 'es-MX', pt: 'pt-BR' };

export interface MarketConfig {
	country: string;
	currency: string;
	distanceUnit: 'mi' | 'km';
	odometerUnit: 'mi' | 'km';
	timezone: string;
}

export interface LocaleBrandSettings {
	defaultLocale?: string;
	market?: MarketConfig;
}

export interface LocaleConfig {
	currency: string;
	distanceUnit: 'mi' | 'km';
	use24Hour: boolean;
}

/** Region/casing aliases share the same supported message and formatter locale. */
export function normalizeLocale(locale: unknown): SupportedLocale | undefined {
	if (typeof locale !== 'string') return undefined;
	const language = localeLanguage(locale);
	return Object.hasOwn(LOCALE_BY_LANGUAGE, language) ? LOCALE_BY_LANGUAGE[language as SupportedLanguage] : undefined;
}

/** Preserves legacy locale-derived units only for brands without a market. */
export function getLocaleConfig(locale: string, brand: LocaleBrandSettings = {}): LocaleConfig {
	const normalized = normalizeLocale(locale) ?? 'en-US';
	const legacy =
		normalized === 'pt-BR'
			? { currency: 'BRL', distanceUnit: 'km' as const, use24Hour: true }
			: normalized === 'es-MX'
				? { currency: 'MXN', distanceUnit: 'km' as const, use24Hour: true }
				: { currency: 'USD', distanceUnit: 'mi' as const, use24Hour: false };
	return {
		currency: brand.market?.currency ?? legacy.currency,
		distanceUnit: brand.market?.distanceUnit ?? legacy.distanceUnit,
		use24Hour: legacy.use24Hour,
	};
}
