import type { BrandPackConfigInput, BrandPackProviders } from './index.js';

export function validConfig(overrides: Partial<BrandPackConfigInput> = {}): BrandPackConfigInput {
	return {
		id: 'testmotors',
		name: 'Example Motors',
		kind: 'oem',
		modules: ['serviceScheduler', 'inventory', 'productComparison'],
		defaultLocale: 'en-US',
		locales: ['en-US', 'pt-BR'],
		market: { country: 'US', currency: 'USD', distanceUnit: 'mi', odometerUnit: 'mi', timezone: 'America/New_York' },
		server: { name: 'testmotors-open-auto', title: 'Example Motors Assistant', description: 'Demo assistant' },
		theme: { primaryColor: '#112233', accentColor: '#445566', css: { light: {}, dark: {} } },
		policy: { applyCatalogConstraintToInventory: false, inventoryPriceType: 'byProductState' },
		...overrides,
	} as BrandPackConfigInput;
}

export function fullProviders(): BrandPackProviders {
	return {
		customers: {} as never,
		dealers: {} as never,
		inventory: {} as never,
		catalog: {} as never,
		service: {} as never,
	};
}

export function validPack(config: Partial<BrandPackConfigInput> = {}) {
	return { apiVersion: 1, config: validConfig(config), providers: fullProviders() };
}
