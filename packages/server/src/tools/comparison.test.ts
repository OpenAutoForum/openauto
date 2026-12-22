import type { BrandPack, CatalogFeatures, CatalogModel, CatalogVersion } from '@openautoforum/brand-pack';
import {
	CompareProductsOutputSchema,
	GetProductTrimsOutputSchema,
	SearchProductsOutputSchema,
} from '@openautoforum/standards/comparison/operations';
import { afterEach, describe, expect, it } from 'vitest';
import { CATALOG_PHOTO_GUIDANCE, CATALOG_WIDGET_DUPLICATION_DO_NOT_SAY } from '../lib/posture.js';
import { resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { testPack } from '../test-support/test-pack.js';

type TestClient = Awaited<ReturnType<typeof createTestClient>>;

const open: TestClient[] = [];
afterEach(async () => {
	while (open.length) await open.pop()?.close();
	resetActivePack();
});

const KESTRIX_TOURING = '100000000000001';
const KESTRIX_SPORT = '100000000000002';
const LUMORA_LONG_RANGE = '100000000000003';
const OTHER_MAKE_ID = '200000000000001';
const UNPRICED_ID = '200000000000002';

const CATEGORY_NAMES: Record<string, string> = {
	General: 'general',
	'Comfort & Convenience': 'comfort',
	Dimensions: 'dimensions',
	Engine: 'engine',
	Exterior: 'exterior',
	'Fuel Economy': 'fuelEconomy',
	'Hybrid & Electric': 'hybrid',
	Infotainment: 'infotainment',
	Interior: 'interior',
	Pricing: 'pricing',
	'Safety & Driver Assist': 'safety',
	Suspension: 'suspension',
	Transmission: 'transmission',
	Warranty: 'warranty',
};

function version(overrides: Partial<CatalogVersion> & Pick<CatalogVersion, 'vehicleId' | 'make' | 'model'>) {
	return {
		uid: overrides.vehicleId,
		modelId: 9,
		modelYear: '2025',
		versionName: 'Base',
		trimName: 'Base',
		msrp: 25000,
		invoice: null,
		delivery: null,
		drivenWheels: null,
		transmissionType: null,
		fuelEconCity: null,
		fuelEconHwy: null,
		numberOfDoors: null,
		bodyStyleName: 'Hatchback',
		headerDescription: null,
		...overrides,
	} satisfies CatalogVersion;
}

async function catalogData() {
	const catalog = testPack.providers.catalog;
	if (!catalog) throw new Error('testPack has no catalog');
	const models: CatalogModel[] = [
		...(await catalog.models()),
		{ make: 'Example Motors', model: 'Kestrix', modelYear: 2024, bodyStyleName: 'SUV', headerDescription: null },
		{ make: 'Sample Auto', model: 'Breeze', modelYear: 2025, bodyStyleName: 'Hatchback', headerDescription: null },
		{
			make: 'Sample Auto',
			model: 'Ghost',
			modelYear: 2025,
			bodyStyleName: 'Sport Utility Vehicle',
			headerDescription: null,
		},
	];
	const versions: CatalogVersion[] = [
		...(await catalog.versions()),
		version({
			vehicleId: 100000000000009,
			make: 'Example Motors',
			model: 'Kestrix',
			modelYear: '2024',
			trimName: 'Touring',
			versionName: 'Touring',
			msrp: 36000,
			bodyStyleName: 'SUV',
		}),
		version({
			vehicleId: Number(OTHER_MAKE_ID),
			make: 'Sample Auto',
			model: 'Breeze',
			trimName: 'Plus',
			versionName: 'Plus',
		}),
		version({ vehicleId: Number(UNPRICED_ID), make: 'Sample Auto', model: 'Ghost', msrp: null }),
	];
	return { models, versions, imageUrls: await catalog.imageUrls() };
}

/** Features that exercise every category name plus an asymmetric feature on the first vehicle only. */
function richFeatures(): CatalogFeatures {
	const features: CatalogFeatures = {};
	for (const id of [KESTRIX_TOURING, KESTRIX_SPORT, LUMORA_LONG_RANGE, OTHER_MAKE_ID]) {
		features[Number(id)] = Object.keys(CATEGORY_NAMES).map((category, index) => ({
			categoryId: index + 1,
			category,
			feature: `${category} feature`,
			content: `${category} value ${id.slice(-1)}`,
		}));
	}
	features[Number(KESTRIX_TOURING)].push({
		categoryId: 4,
		category: 'Engine',
		feature: 'Only on touring',
		content: 'Yes',
	});
	features[Number(OTHER_MAKE_ID)].push({
		categoryId: 99,
		category: 'Unmapped Category',
		feature: 'Ignored',
		content: 'x',
	});
	return features;
}

async function comparisonPack(base: BrandPack = testPack): Promise<BrandPack> {
	const data = await catalogData();
	const features = richFeatures();
	return {
		...base,
		providers: {
			...base.providers,
			catalog: {
				models: async () => data.models,
				versions: async () => data.versions,
				imageUrls: async () => data.imageUrls,
				features: async () => features,
			},
		},
	};
}

async function connect(pack?: BrandPack): Promise<TestClient> {
	const test = await createTestClient(pack ?? (await comparisonPack()));
	open.push(test);
	return test;
}

async function call(test: TestClient, name: string, args: Record<string, unknown>) {
	return test.client.callTool({ name, arguments: args });
}

async function searchProducts(test: TestClient, args: Record<string, unknown>) {
	const result = await call(test, 'search_products', args);
	return SearchProductsOutputSchema.parse(result.structuredContent);
}

async function trims(test: TestClient, args: Record<string, unknown>) {
	const result = await call(test, 'get_product_trims', args);
	return GetProductTrimsOutputSchema.parse(result.structuredContent);
}

async function compare(test: TestClient, args: Record<string, unknown>) {
	const result = await call(test, 'compare_products', args);
	return CompareProductsOutputSchema.parse(result.structuredContent);
}

describe('search_products', () => {
	it('returns the model lineup for a make with aggregated years, body styles and price range', async () => {
		const test = await connect();
		const data = await searchProducts(test, { make: 'Example Motors' });
		expect(data.make).toBe('Example Motors');
		expect(data.models.map((m) => m.modelName).sort()).toEqual(['Kestrix', 'Lumora One']);
		const kestrix = data.models.find((m) => m.modelName === 'Kestrix');
		expect(kestrix?.modelYears).toEqual([2024, 2025]);
		expect(kestrix?.bodyStyles).toEqual(['SUV']);
		expect(kestrix?.urlModelName).toBe('kestrix');
		expect(kestrix?.minMSRP).toBe(36000);
		expect(kestrix?.maxMSRP).toBe(41000);
		const lumora = data.models.find((m) => m.modelName === 'Lumora One');
		expect(lumora?.urlModelName).toBe('lumora-one');
		expect(lumora?.maxMSRP).toBeUndefined();
		for (const model of data.models) for (const year of model.modelYears) expect(typeof year).toBe('number');
	});

	it('matches the make case-insensitively', async () => {
		const test = await connect();
		const data = await searchProducts(test, { make: 'example motors' });
		expect(data.models.length).toBe(2);
	});

	it('filters by modelYear, bodyStyles and price range with AND semantics', async () => {
		const test = await connect();
		expect(
			(await searchProducts(test, { make: 'Example Motors', modelYear: 2024 })).models.map((m) => m.modelName),
		).toEqual(['Kestrix']);
		expect(
			(await searchProducts(test, { make: 'Example Motors', bodyStyles: ['SEDAN'] })).models.map((m) => m.modelName),
		).toEqual(['Lumora One']);
		expect(
			(await searchProducts(test, { make: 'Example Motors', minPrice: 45000 })).models.map((m) => m.modelName),
		).toEqual(['Lumora One']);
		expect(
			(await searchProducts(test, { make: 'Example Motors', maxPrice: 40000 })).models.map((m) => m.modelName),
		).toEqual(['Kestrix']);
		expect(
			(await searchProducts(test, { make: 'Example Motors', modelYear: 2024, bodyStyles: ['SEDAN'] })).models,
		).toEqual([]);
	});

	it('maps catalog body style names onto the standards enum and skips unpriced models', async () => {
		const test = await connect();
		const data = await searchProducts(test, { make: 'Sample Auto' });
		expect(data.models.map((m) => m.modelName)).toEqual(['Breeze']);
		expect(data.models[0]?.bodyStyles).toEqual(['HATCHBACK']);
	});

	it('returns noResults guidance for an unknown make or a year with no data', async () => {
		const test = await connect();
		for (const args of [{ make: 'Nonexistent Make' }, { make: 'Example Motors', modelYear: 1900 }]) {
			const data = await searchProducts(test, args);
			expect(data.models).toEqual([]);
			expect(data.SYSTEM_CONSTRAINT).toMatchObject({
				noResults: true,
				catalogIsInventory: false,
				demoData: true,
			});
		}
	});

	it('marks retailer catalog results as general research rather than purchasable inventory', async () => {
		const retailer: BrandPack = {
			...(await comparisonPack()),
			config: {
				...testPack.config,
				kind: 'retailer',
				name: 'Sample Retailer',
				policy: { applyCatalogConstraintToInventory: false, inventoryPriceType: 'byProductState' },
			},
		};
		const test = await connect(retailer);
		for (const modelYear of [2025, 1900]) {
			const data = await searchProducts(test, { make: 'Example Motors', modelYear });
			expect(data.SYSTEM_CONSTRAINT).toMatchObject({
				retailerScope: 'Sample Retailer',
				catalogIsInventory: false,
				externalSearchRequiresUserConsent: true,
			});
		}
	});

	it('rejects an empty make through the input schema', async () => {
		const test = await connect();
		expect((await call(test, 'search_products', { make: '' })).isError).toBe(true);
	});
});

describe('get_product_trims', () => {
	it('returns trims with string ids, numeric year and image URL', async () => {
		const test = await connect();
		const data = await trims(test, { make: 'Example Motors', model: 'Kestrix' });
		expect(data.modelYear).toBe(2025);
		expect(data.trims.map((t) => t.trimName).sort()).toEqual(['Sport', 'Touring']);
		const touring = data.trims.find((t) => t.trimName === 'Touring');
		expect(touring?.vehicleId).toBe(KESTRIX_TOURING);
		expect(typeof touring?.uid).toBe('string');
		expect(typeof touring?.modelYear).toBe('number');
		expect(touring?.msrp).toBe(38000);
		expect(touring?.imageUrl).toBe(`https://images.example.com/catalog/${KESTRIX_TOURING}.jpg`);
		expect(touring?.delivery).toBe(1200);
		expect(touring?.invoice).toBeUndefined();
	});

	it('resolves the latest year by default and an exact year when provided', async () => {
		const test = await connect();
		expect((await trims(test, { make: 'Example Motors', model: 'Kestrix' })).modelYear).toBe(2025);
		const older = await trims(test, { make: 'Example Motors', model: 'Kestrix', modelYear: 2024 });
		expect(older.modelYear).toBe(2024);
		expect(older.trims).toHaveLength(1);
		expect(older.trims[0]?.msrp).toBe(36000);
	});

	it('is case-insensitive on make and model', async () => {
		const test = await connect();
		const data = await trims(test, { make: 'EXAMPLE MOTORS', model: 'lumora one' });
		expect(data.trims).toHaveLength(1);
	});

	it('returns noResults guidance for an unknown model or a year without versions', async () => {
		const test = await connect();
		const unknown = await trims(test, { make: 'Example Motors', model: 'Nope' });
		expect(unknown.trims).toEqual([]);
		expect(unknown.SYSTEM_CONSTRAINT).toMatchObject({ noResults: true });
		const noYear = await trims(test, { make: 'Example Motors', model: 'Kestrix', modelYear: 1999 });
		expect(noYear.trims).toEqual([]);
		expect(noYear.SYSTEM_CONSTRAINT).toMatchObject({ noResults: true });
	});

	it('only returns priced trims', async () => {
		const test = await connect();
		const data = await trims(test, { make: 'Sample Auto', model: 'Ghost' });
		expect(data.trims).toEqual([]);
		expect(data.SYSTEM_CONSTRAINT).toMatchObject({ noResults: true });
	});

	it('returns vehicle ids that resolve in compare_products', async () => {
		const test = await connect();
		const ids = (await trims(test, { make: 'Example Motors', model: 'Kestrix' })).trims.map((t) => t.vehicleId);
		const data = await compare(test, { vehicleIds: ids });
		expect(data.vehicles.map((v) => v.vehicleId)).toEqual(ids);
	});
});

describe('compare_products', () => {
	it('returns vehicles in input order with string ids, numeric years and badges', async () => {
		const test = await connect();
		const data = await compare(test, {
			vehicleIds: [LUMORA_LONG_RANGE, KESTRIX_TOURING],
			badges: [{ vehicleId: KESTRIX_TOURING, label: 'Best for families' }],
		});
		expect(data.vehicles.map((v) => v.vehicleId)).toEqual([LUMORA_LONG_RANGE, KESTRIX_TOURING]);
		expect(typeof data.vehicles[0]?.modelYear).toBe('number');
		expect(data.vehicles[0]?.badge).toBeUndefined();
		expect(data.vehicles[1]?.badge).toBe('Best for families');
		expect(data.vehicles[1]?.imageUrl).toContain(KESTRIX_TOURING);
	});

	it('defaults focusCategories and echoes explicit ones', async () => {
		const test = await connect();
		const ids = [KESTRIX_TOURING, KESTRIX_SPORT];
		expect((await compare(test, { vehicleIds: ids })).focusCategories).toEqual([
			'engine',
			'transmission',
			'fuelEconomy',
			'safety',
		]);
		expect(
			(await compare(test, { vehicleIds: ids, focusCategories: ['interior', 'warranty'] })).focusCategories,
		).toEqual(['interior', 'warranty']);
	});

	it('maps every provider category name to its slug with string category ids and drops unmapped ones', async () => {
		const test = await connect();
		const data = await compare(test, { vehicleIds: [KESTRIX_TOURING, OTHER_MAKE_ID] });
		expect(data.categories.map((c) => c.category).sort()).toEqual(Object.values(CATEGORY_NAMES).sort());
		for (const category of data.categories) expect(typeof category.categoryId).toBe('string');
		expect(data.categories.flatMap((c) => c.features.map((f) => f.feature))).not.toContain('Ignored');
	});

	it('keeps features present on a single vehicle with one value and aligns shared features', async () => {
		const test = await connect();
		const data = await compare(test, { vehicleIds: [KESTRIX_TOURING, KESTRIX_SPORT] });
		const engine = data.categories.find((c) => c.category === 'engine');
		const only = engine?.features.find((f) => f.feature === 'Only on touring');
		expect(only?.values).toEqual([{ vehicleId: KESTRIX_TOURING, content: 'Yes' }]);
		const shared = engine?.features.find((f) => f.feature === 'Engine feature');
		expect(shared?.values.map((v) => v.vehicleId)).toEqual([KESTRIX_TOURING, KESTRIX_SPORT]);
		expect(shared?.values.map((v) => v.content)).toEqual(['Engine value 1', 'Engine value 2']);
	});

	it('works for a cross-make comparison and ignores focusCategories as a filter', async () => {
		const test = await connect();
		const data = await compare(test, { vehicleIds: [KESTRIX_TOURING, OTHER_MAKE_ID], focusCategories: ['safety'] });
		expect(data.vehicles.map((v) => v.make)).toEqual(['Example Motors', 'Sample Auto']);
		expect(data.categories.length).toBe(Object.keys(CATEGORY_NAMES).length);
	});

	it('uses the conversation locale when asking the provider for features', async () => {
		const seen: string[] = [];
		const base = await comparisonPack();
		const catalog = base.providers.catalog;
		if (!catalog) throw new Error('no catalog');
		const test = await connect({
			...base,
			providers: {
				...base.providers,
				catalog: {
					...catalog,
					features: async (locale) => {
						seen.push(locale);
						return catalog.features(locale);
					},
				},
			},
		});
		await compare(test, { vehicleIds: [KESTRIX_TOURING, KESTRIX_SPORT], conversationLocale: 'pt-BR' });
		expect(seen).toEqual(['pt-BR']);
	});

	it('reports unresolved vehicle ids without throwing', async () => {
		const test = await connect();
		const data = await compare(test, { vehicleIds: [KESTRIX_TOURING, '999999999999999'] });
		expect(data.vehicles).toEqual([]);
		expect(data.categories).toEqual([]);
		expect(data.SYSTEM_CONSTRAINT).toMatchObject({ unresolvedVehicleIds: ['999999999999999'] });
	});

	it('accepts five vehicles and rejects one or six', async () => {
		const test = await connect();
		const five = [KESTRIX_TOURING, KESTRIX_SPORT, LUMORA_LONG_RANGE, OTHER_MAKE_ID, KESTRIX_TOURING];
		expect((await compare(test, { vehicleIds: five })).vehicles).toHaveLength(5);
		expect((await call(test, 'compare_products', { vehicleIds: [KESTRIX_TOURING] })).isError).toBe(true);
		expect((await call(test, 'compare_products', { vehicleIds: [...five, KESTRIX_SPORT] })).isError).toBe(true);
	});

	it('adds widget guidance and the pack catalog constraint to SYSTEM_CONSTRAINT', async () => {
		const test = await connect();
		const data = await compare(test, { vehicleIds: [KESTRIX_TOURING, KESTRIX_SPORT] });
		expect(data.SYSTEM_CONSTRAINT).toMatchObject({
			widgetRendersComparisonCards: true,
			doNotRepeatWidgetContent: true,
			demoData: true,
		});
	});
});

describe('catalog photo guidance', () => {
	function expectPhotoGuidance(constraint: Record<string, unknown> | undefined) {
		expect(constraint?.photoGuidance).toBe(CATALOG_PHOTO_GUIDANCE);
		expect(constraint?.doNotSay).toContain(CATALOG_WIDGET_DUPLICATION_DO_NOT_SAY);
	}

	it('is included in every SYSTEM_CONSTRAINT of search_products, get_product_trims and compare_products', async () => {
		const test = await connect();
		expectPhotoGuidance((await searchProducts(test, { make: 'Example Motors' })).SYSTEM_CONSTRAINT);
		expectPhotoGuidance((await searchProducts(test, { make: 'Nonexistent Make' })).SYSTEM_CONSTRAINT);
		expectPhotoGuidance((await trims(test, { make: 'Example Motors', model: 'Kestrix' })).SYSTEM_CONSTRAINT);
		expectPhotoGuidance((await trims(test, { make: 'Example Motors', model: 'Nope' })).SYSTEM_CONSTRAINT);
		const compared = await compare(test, { vehicleIds: [KESTRIX_TOURING, KESTRIX_SPORT] });
		expectPhotoGuidance(compared.SYSTEM_CONSTRAINT);
		expect(compared.SYSTEM_CONSTRAINT?.doNotSay).toContain('MSRP or feature values repeated for every card');
		expectPhotoGuidance((await compare(test, { vehicleIds: [KESTRIX_TOURING, '999'] })).SYSTEM_CONSTRAINT);
	});
});

describe('comparison tool registration', () => {
	it('registers the three comparison tools with a widget on compare_products', async () => {
		const test = await connect();
		const { tools } = await test.client.listTools();
		const names = tools.map((t) => t.name);
		expect(names).toEqual(expect.arrayContaining(['search_products', 'get_product_trims', 'compare_products']));
		expect(tools.find((t) => t.name === 'compare_products')?._meta?.ui).toMatchObject({
			visibility: ['model', 'app'],
			resourceUri: expect.stringContaining('product-comparison'),
		});
		expect(tools.find((t) => t.name === 'search_products')?._meta?.ui).toMatchObject({ visibility: ['model'] });
	});

	it('does not register them when productComparison is off', async () => {
		const base = await comparisonPack();
		const test = await connect({ ...base, config: { ...testPack.config, modules: ['serviceScheduler', 'inventory'] } });
		const names = (await test.client.listTools()).tools.map((t) => t.name);
		expect(names).not.toContain('search_products');
		expect(names).not.toContain('compare_products');
	});
});
