/**
 * Inventory App Config
 *
 * Reads brand info from window.__OPEN_AUTO_CONFIG__ (injected by server-side
 * HTML assembly). Provides tool names and formatter defaults.
 */

import { getLocaleConfig } from '../../shared/utils/formatters.js';
import type { FormatterOptions } from '../utils/formatters.js';

export interface InventoryAppConfig {
	brand: {
		id: string;
		name: string;
	};
	tools: {
		search: string;
		listing: string;
	};
	formatter: FormatterOptions;
	/** Postal rules follow the server market, independently of UI language. */
	marketLocale?: string;
	display: {
		maxResults: number;
	};
}

let cachedConfig: InventoryAppConfig | undefined;
let cachedBrandKey: string | undefined;

export function resolveInventoryAppConfig(): InventoryAppConfig {
	const openAutoConfig = (
		window as unknown as {
			__OPEN_AUTO_CONFIG__?: {
				brand?: { id?: string; name?: string };
				locale?: string;
				defaultLocale?: string;
				market?: {
					country?: string;
					currency?: string;
					distanceUnit?: 'mi' | 'km';
				};
			};
		}
	).__OPEN_AUTO_CONFIG__;

	const brandId = openAutoConfig?.brand?.id ?? '';
	const brandName = openAutoConfig?.brand?.name ?? '';
	const locale = openAutoConfig?.locale ?? openAutoConfig?.defaultLocale ?? 'en-US';
	const market = openAutoConfig?.market;
	const marketLocale =
		market?.country === 'BR'
			? 'pt-BR'
			: market?.country === 'MX'
				? 'es-MX'
				: market?.country === 'US'
					? 'en-US'
					: locale;
	const localeConfig = getLocaleConfig(locale);
	const brandKey = JSON.stringify([brandId, brandName, locale, market]);

	if (cachedConfig && cachedBrandKey === brandKey) {
		return cachedConfig;
	}

	cachedBrandKey = brandKey;
	cachedConfig = {
		brand: { id: brandId, name: brandName },
		tools: { search: 'search_inventory', listing: 'get_inventory_listing' },
		formatter: {
			locale,
			currencyCode: market?.currency ?? localeConfig.currency,
			distanceUnit: market?.distanceUnit ?? localeConfig.distanceUnit,
		},
		marketLocale,
		display: { maxResults: 30 },
	};

	return cachedConfig;
}
