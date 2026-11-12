import type { BrandPackConfig } from './config.js';

export type BrowserBrandConfig = Pick<
	BrandPackConfig,
	| 'id'
	| 'name'
	| 'kind'
	| 'defaultLocale'
	| 'locales'
	| 'market'
	| 'theme'
	| 'notices'
	| 'inventorySnapshot'
	| 'inventoryHighlights'
	| 'homeDeliveryCountry'
	| 'makes'
>;

/** Explicit allowlist: nothing else (policy, server, providers) may reach widget HTML. */
export function toBrowserConfig(config: BrandPackConfig): BrowserBrandConfig {
	return {
		id: config.id,
		name: config.name,
		kind: config.kind,
		defaultLocale: config.defaultLocale,
		locales: config.locales,
		market: config.market,
		theme: config.theme,
		notices: config.notices,
		inventorySnapshot: config.inventorySnapshot,
		inventoryHighlights: config.inventoryHighlights,
		homeDeliveryCountry: config.homeDeliveryCountry,
		makes: config.makes,
	};
}
