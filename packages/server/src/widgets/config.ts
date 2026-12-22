import { type BrandPackConfig, type BrowserBrandConfig, toBrowserConfig } from '@openautoforum/brand-pack';
import { normalizeLocale } from '../lib/locale-config.js';
import { resolvePackAssetUrl } from '../lib/pack-asset-url.js';
import { getRuntime } from '../pack/active-pack.js';

/** Serialized into widget HTML as `window.__OPEN_AUTO_CONFIG__`: the browser allowlist only. */
export type WidgetConfig = {
	brand: BrowserBrandConfig;
	/** Forced conversation locale (runtime override); otherwise the widget follows the host. */
	locale?: string;
	defaultLocale: string;
	market: BrowserBrandConfig['market'];
};

export function buildWidgetConfig(config: BrandPackConfig): WidgetConfig {
	const brand = toBrowserConfig(config);
	const logoUrl = resolvePackAssetUrl(brand.theme.logoUrl);
	const locale = normalizeLocale(getRuntime().locale);
	return {
		brand: { ...brand, theme: { ...brand.theme, ...(logoUrl && { logoUrl }) } },
		...(locale && { locale }),
		defaultLocale: config.defaultLocale,
		market: config.market,
	};
}

export { buildToolWidgetMeta, getTemplateUri } from './meta.js';
