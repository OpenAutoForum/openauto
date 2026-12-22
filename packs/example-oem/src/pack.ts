import { fileURLToPath } from 'node:url';
import { type BrandPackConfigInput, defineBrandPack, fromData } from '@openautoforum/brand-pack';
import { BRAND_DOMAIN, BRAND_ID, BRAND_NAME, MAKE } from './brand.js';
import { catalogFeatures, catalogModels, catalogVersions } from './data/catalog.js';
import { customers } from './data/customers.js';
import { dealers } from './data/dealers.js';
import { modelImagePath } from './data/images.js';
import { inventory } from './data/inventory.js';
import { vehicles } from './data/vehicles.js';

const config: BrandPackConfigInput = {
	id: `${BRAND_ID}-motors`,
	name: BRAND_NAME,
	kind: 'oem',
	modules: ['serviceScheduler', 'inventory', 'productComparison'],
	defaultLocale: 'en-US',
	locales: ['en-US', 'pt-BR'],
	market: { country: 'US', currency: 'USD', distanceUnit: 'mi', odometerUnit: 'mi', timezone: 'America/Denver' },
	supportedCities: [...new Set(dealers.map((d) => d.address.city))],
	notices: {
		oauth: {
			'en-US': `Demo sign-in for ${BRAND_NAME}, a fictional brand. All accounts, vehicles and dealers are invented demo data.`,
			'pt-BR': `Login de demonstração da ${BRAND_NAME}, uma marca fictícia. Todas as contas, veículos e concessionárias são dados de demonstração inventados.`,
		},
		widget: {
			'en-US': `${BRAND_NAME} is fictional. Everything shown here is invented demo data.`,
			'pt-BR': `${BRAND_NAME} é uma marca fictícia. Tudo o que é exibido aqui são dados de demonstração inventados.`,
		},
		simulatedInventory: {
			'en-US': `Fictional demo stock with invented prices. ${BRAND_NAME} does not exist.`,
			'pt-BR': `Estoque fictício de demonstração com preços inventados. A ${BRAND_NAME} não existe.`,
		},
	},
	policy: {
		productCatalogConstraint: {
			catalogIsInventory: false,
			demoData: true,
			inventoryNotice: `The ${MAKE} catalog describes models, not stock. Confirm availability with search_inventory.`,
		},
		applyCatalogConstraintToInventory: false,
		inventoryPriceType: 'byProductState',
	},
	server: {
		name: `${BRAND_ID}-open-auto`,
		title: `${BRAND_NAME} Assistant`,
		description: `Demo assistant for ${BRAND_NAME}, a fictional brand with invented data.`,
		websiteUrl: `https://${BRAND_DOMAIN}`,
	},
	theme: {
		primaryColor: '#14532d',
		accentColor: '#f59e0b',
		logoUrl: '/pack-assets/logo.svg',
		logoAltText: BRAND_NAME,
		css: { light: {}, dark: {} },
	},
};

export default defineBrandPack({
	apiVersion: 1,
	config,
	providers: fromData(
		{
			customers,
			vehicles,
			dealers,
			inventory,
			catalog: {
				models: catalogModels,
				versions: catalogVersions,
				imageUrls: Object.fromEntries(catalogVersions.map((v) => [v.vehicleId, modelImagePath(v.model)])),
				features: catalogFeatures,
			},
		},
		{ defaultLocale: 'en-US' },
	),
	assetsDir: fileURLToPath(new URL('../assets', import.meta.url)),
});
