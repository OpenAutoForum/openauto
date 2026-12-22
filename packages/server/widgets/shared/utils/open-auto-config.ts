import type { BrowserBrandConfig, Localized } from '@openautoforum/brand-pack';

/** Shape of `window.__OPEN_AUTO_CONFIG__`, injected by the server from the pack's browser allowlist. */
export interface OpenAutoWindowConfig {
	brand?: Partial<BrowserBrandConfig>;
	locale?: string;
	defaultLocale?: string;
	market?: Partial<BrowserBrandConfig['market']>;
}

export function readOpenAutoConfig(): OpenAutoWindowConfig | undefined {
	if (typeof window === 'undefined') return undefined;
	return (window as unknown as { __OPEN_AUTO_CONFIG__?: OpenAutoWindowConfig }).__OPEN_AUTO_CONFIG__;
}

/** Same rule as the server: locale -> defaultLocale -> first non-empty value. Never a key or "undefined". */
export function resolveLocalized(
	value: Localized | undefined,
	locale: string,
	defaultLocale: string | undefined,
): string | undefined {
	if (!value) return undefined;
	return (
		value[locale] ||
		(defaultLocale ? value[defaultLocale] : undefined) ||
		Object.values(value).find((v) => v) ||
		undefined
	);
}
