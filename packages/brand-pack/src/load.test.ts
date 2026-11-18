import { describe, expect, it } from 'vitest';
import { validPack } from './fixture.test-util.js';
import { BrandPackError, loadBrandPack, MODULE_PROVIDERS, type OpenAutoModule } from './index.js';

function catchError(fn: () => unknown): BrandPackError {
	try {
		fn();
	} catch (error) {
		expect(error).toBeInstanceOf(BrandPackError);
		return error as BrandPackError;
	}
	throw new Error('expected loadBrandPack to throw');
}

describe('loadBrandPack', () => {
	it('loads a valid pack and resolves modules from config', () => {
		const loaded = loadBrandPack(validPack());
		expect(loaded.apiVersion).toBe(1);
		expect(loaded.modules).toEqual(loaded.config.modules);
		expect(loaded.config.supportedCities).toEqual([]);
		expect(loaded.config.imageOrigins).toEqual([]);
		expect(loaded.config.notices).toEqual({});
		expect(loaded.config.policy.applyCatalogConstraintToInventory).toBe(false);
		expect(loaded.config.policy.inventoryPriceType).toBe('byProductState');
		expect(loaded.config.ownedVehicles).toBe(true);
	});

	it('accepts a pack without owned-vehicle data when serviceScheduler is not declared', () => {
		const loaded = loadBrandPack(validPack({ ownedVehicles: false, modules: ['inventory', 'productComparison'] }));
		expect(loaded.config.ownedVehicles).toBe(false);
	});

	it('rejects serviceScheduler for a pack without owned-vehicle data', () => {
		const error = catchError(() => loadBrandPack(validPack({ ownedVehicles: false })));
		expect(error.code).toBe('INVALID_CONFIG');
		expect(error.message).toContain('ownedVehicles: serviceScheduler requires owned-vehicle data');
	});

	it('rejects non-object packs with INVALID_CONFIG', () => {
		expect(catchError(() => loadBrandPack(null)).code).toBe('INVALID_CONFIG');
		expect(catchError(() => loadBrandPack('x')).code).toBe('INVALID_CONFIG');
	});

	it('rejects apiVersion !== 1 with code API_VERSION', () => {
		const error = catchError(() => loadBrandPack({ ...validPack(), apiVersion: 2 }));
		expect(error.code).toBe('API_VERSION');
	});

	it('rejects invalid config with code INVALID_CONFIG and the zod path in the message', () => {
		const pack = validPack();
		const bad = { ...pack, config: { ...pack.config, market: { ...pack.config.market, currency: 42 } } };
		const error = catchError(() => loadBrandPack(bad));
		expect(error.code).toBe('INVALID_CONFIG');
		expect(error.message).toContain('market.currency');
		expect(error.name).toBe('BrandPackError');
	});

	it('rejects an invalid id', () => {
		expect(catchError(() => loadBrandPack(validPack({ id: 'Bad Id' }))).code).toBe('INVALID_CONFIG');
	});

	it('rejects defaultLocale not in locales', () => {
		const error = catchError(() => loadBrandPack(validPack({ defaultLocale: 'es-MX' })));
		expect(error.code).toBe('INVALID_CONFIG');
		expect(error.message).toContain('defaultLocale');
	});

	it('rejects locales the server has no UI language for, naming the supported ones', () => {
		const error = catchError(() => loadBrandPack(validPack({ defaultLocale: 'fr-FR', locales: ['fr-FR'] })));
		expect(error.code).toBe('INVALID_CONFIG');
		expect(error.message).toContain('defaultLocale: Unsupported locale "fr-FR"');
		expect(error.message).toContain('locales.0: Unsupported locale "fr-FR"');
		expect(error.message).toContain('Supported languages: en, es, pt');
	});

	it('accepts region variants of supported languages', () => {
		expect(() => loadBrandPack(validPack({ defaultLocale: 'pt-PT', locales: ['pt-PT', 'es-ES', 'en'] }))).not.toThrow();
	});

	it('rejects an empty modules list', () => {
		expect(catchError(() => loadBrandPack(validPack({ modules: [] }))).code).toBe('INVALID_CONFIG');
	});

	it.each(Object.entries(MODULE_PROVIDERS))(
		'rejects %s enabled without its providers (MISSING_PROVIDER names module and provider)',
		(module, providers) => {
			for (const provider of providers) {
				const pack = validPack({ modules: [module as OpenAutoModule] });
				const { [provider]: _removed, ...rest } = pack.providers;
				const error = catchError(() => loadBrandPack({ ...pack, providers: rest }));
				expect(error.code).toBe('MISSING_PROVIDER');
				expect(error.message).toContain(`Module "${module}" requires provider "${provider}"`);
			}
		},
	);

	it('does not require providers of disabled modules', () => {
		const pack = validPack({ modules: ['productComparison'] });
		const loaded = loadBrandPack({ ...pack, providers: { catalog: pack.providers.catalog } });
		expect(loaded.modules).toEqual(['productComparison']);
	});

	it('rejects an options.modules entry the pack does not declare with MODULE_NOT_IN_PACK', () => {
		const pack = validPack({ modules: ['inventory'] });
		const error = catchError(() => loadBrandPack(pack, { modules: ['serviceScheduler'] }));
		expect(error.code).toBe('MODULE_NOT_IN_PACK');
		expect(error.message).toContain('serviceScheduler');
	});

	it('narrows modules to options.modules when given', () => {
		const loaded = loadBrandPack(validPack(), { modules: ['inventory'] });
		expect(loaded.modules).toEqual(['inventory']);
	});

	it('only checks providers for the narrowed modules', () => {
		const pack = validPack();
		const { catalog: _catalog, ...rest } = pack.providers;
		const loaded = loadBrandPack({ ...pack, providers: rest }, { modules: ['inventory'] });
		expect(loaded.modules).toEqual(['inventory']);
	});
});
