import type { Localized } from './config.js';

/** locale -> defaultLocale -> first non-empty value -> undefined. */
export function resolveLocalized(
	value: Localized | undefined,
	locale: string,
	defaultLocale: string,
): string | undefined {
	if (!value) return undefined;
	return value[locale] || value[defaultLocale] || Object.values(value).find((v) => v) || undefined;
}
