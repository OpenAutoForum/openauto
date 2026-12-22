import type { CatalogFeature, CatalogFeatures, CatalogModel, CatalogVersion } from '@openautoforum/brand-pack';
import { MAKE } from '../brand.js';

const MODEL_YEAR = 2025;

type Powertrain = 'combustion' | 'electric';

interface ModelSpec {
	model: string;
	modelId: number;
	bodyStyleName: string;
	headerDescription: string;
	doors: string;
	powertrain: Powertrain;
}

interface VersionSpec {
	model: string;
	trim: string;
	msrp: number;
	drivenWheels: string;
	transmissionType: string;
	transmissionPt: string;
	engine: string;
	enginePt: string;
	power: string;
	/** City/highway mpg for combustion, MPGe for electric. */
	city: string;
	hwy: string;
	/** Electric only. */
	range?: string;
	battery?: string;
	/** Count of standard driver-assist packages; drives the safety rows. */
	assistTier: 1 | 2 | 3;
}

const modelSpecs: ModelSpec[] = [
	{
		model: 'Strata',
		modelId: 1,
		bodyStyleName: 'SUV',
		headerDescription: 'Five-seat crossover SUV',
		doors: '4',
		powertrain: 'combustion',
	},
	{
		model: 'Corvane',
		modelId: 2,
		bodyStyleName: 'Sedan',
		headerDescription: 'Compact commuter sedan',
		doors: '4',
		powertrain: 'combustion',
	},
	{
		model: 'Ridgeback',
		modelId: 3,
		bodyStyleName: 'Pickup',
		headerDescription: 'Mid-size four-wheel-drive pickup',
		doors: '4',
		powertrain: 'combustion',
	},
	{
		model: 'Nimbus EV',
		modelId: 4,
		bodyStyleName: 'SUV',
		headerDescription: 'All-electric crossover SUV',
		doors: '4',
		powertrain: 'electric',
	},
];

const versionSpecs: VersionSpec[] = [
	{
		model: 'Strata',
		trim: 'Core',
		msrp: 31900,
		drivenWheels: 'FWD',
		transmissionType: '8-speed automatic',
		transmissionPt: 'Automática de 8 marchas',
		engine: '2.0L turbo 4-cylinder',
		enginePt: '2.0L turbo de 4 cilindros',
		power: '235 hp',
		city: '24 mpg',
		hwy: '32 mpg',
		assistTier: 1,
	},
	{
		model: 'Strata',
		trim: 'Sport',
		msrp: 34900,
		drivenWheels: 'AWD',
		transmissionType: '8-speed automatic',
		transmissionPt: 'Automática de 8 marchas',
		engine: '2.0L turbo 4-cylinder',
		enginePt: '2.0L turbo de 4 cilindros',
		power: '250 hp',
		city: '22 mpg',
		hwy: '30 mpg',
		assistTier: 2,
	},
	{
		model: 'Strata',
		trim: 'Summit',
		msrp: 39900,
		drivenWheels: 'AWD',
		transmissionType: '8-speed automatic',
		transmissionPt: 'Automática de 8 marchas',
		engine: '2.0L turbo 4-cylinder',
		enginePt: '2.0L turbo de 4 cilindros',
		power: '250 hp',
		city: '22 mpg',
		hwy: '29 mpg',
		assistTier: 3,
	},
	{
		model: 'Corvane',
		trim: 'Base',
		msrp: 26500,
		drivenWheels: 'FWD',
		transmissionType: 'CVT',
		transmissionPt: 'CVT',
		engine: '1.8L 4-cylinder',
		enginePt: '1.8L de 4 cilindros',
		power: '165 hp',
		city: '29 mpg',
		hwy: '38 mpg',
		assistTier: 1,
	},
	{
		model: 'Corvane',
		trim: 'Touring',
		msrp: 29900,
		drivenWheels: 'FWD',
		transmissionType: 'CVT',
		transmissionPt: 'CVT',
		engine: '1.8L 4-cylinder',
		enginePt: '1.8L de 4 cilindros',
		power: '175 hp',
		city: '28 mpg',
		hwy: '37 mpg',
		assistTier: 2,
	},
	{
		model: 'Ridgeback',
		trim: 'Work',
		msrp: 36500,
		drivenWheels: '4WD',
		transmissionType: '8-speed automatic',
		transmissionPt: 'Automática de 8 marchas',
		engine: '3.0L V6',
		enginePt: '3.0L V6',
		power: '285 hp',
		city: '18 mpg',
		hwy: '24 mpg',
		assistTier: 1,
	},
	{
		model: 'Ridgeback',
		trim: 'Trail',
		msrp: 42900,
		drivenWheels: '4WD',
		transmissionType: '8-speed automatic',
		transmissionPt: 'Automática de 8 marchas',
		engine: '3.0L V6',
		enginePt: '3.0L V6',
		power: '290 hp',
		city: '17 mpg',
		hwy: '23 mpg',
		assistTier: 3,
	},
	{
		model: 'Nimbus EV',
		trim: 'Standard Range',
		msrp: 42900,
		drivenWheels: 'FWD',
		transmissionType: 'Single-speed',
		transmissionPt: 'Velocidade única',
		engine: 'Single electric motor',
		enginePt: 'Motor elétrico único',
		power: '215 hp',
		city: '118 MPGe',
		hwy: '104 MPGe',
		range: '260 mi',
		battery: '68 kWh',
		assistTier: 2,
	},
	{
		model: 'Nimbus EV',
		trim: 'Long Range',
		msrp: 48900,
		drivenWheels: 'AWD',
		transmissionType: 'Single-speed',
		transmissionPt: 'Velocidade única',
		engine: 'Dual electric motors',
		enginePt: 'Dois motores elétricos',
		power: '340 hp',
		city: '112 MPGe',
		hwy: '99 MPGe',
		range: '330 mi',
		battery: '88 kWh',
		assistTier: 3,
	},
];

export const catalogModels: CatalogModel[] = modelSpecs.map((m) => ({
	make: MAKE,
	model: m.model,
	modelYear: MODEL_YEAR,
	bodyStyleName: m.bodyStyleName,
	headerDescription: m.headerDescription,
}));

const modelByName = new Map(modelSpecs.map((m) => [m.model, m]));

export const catalogVersions: CatalogVersion[] = versionSpecs.map((v, i) => {
	const model = modelByName.get(v.model) as ModelSpec;
	const vehicleId = 700000000000001 + i;
	return {
		vehicleId,
		uid: vehicleId,
		modelId: model.modelId,
		make: MAKE,
		model: v.model,
		modelYear: String(MODEL_YEAR),
		versionName: v.trim,
		trimName: v.trim,
		msrp: v.msrp,
		invoice: null,
		delivery: 1295,
		drivenWheels: v.drivenWheels,
		transmissionType: v.transmissionType,
		fuelEconCity: v.city,
		fuelEconHwy: v.hwy,
		numberOfDoors: model.doors,
		bodyStyleName: model.bodyStyleName,
		headerDescription: model.headerDescription,
	};
});

type Locale = 'en-US' | 'pt-BR';

const L = {
	'en-US': {
		engine: 'Engine type',
		power: 'Horsepower',
		transmission: 'Transmission type',
		drivetrain: 'Drivetrain',
		city: 'City',
		hwy: 'Highway',
		range: 'Estimated range',
		battery: 'Battery capacity',
		charging: 'Fast charging',
		chargingValue: '10-80% in about 30 min',
		aeb: 'Automatic emergency braking',
		acc: 'Adaptive cruise control',
		blind: 'Blind-spot monitoring',
		lane: 'Lane-keeping assist',
		surround: 'Surround-view camera',
		standard: 'Standard',
		notAvailable: 'Not available',
		heated: 'Heated front seats',
		screen: 'Touchscreen size',
		warranty: 'Basic warranty',
		warrantyValue: '4 years / 50,000 miles',
		pt: false,
	},
	'pt-BR': {
		engine: 'Tipo de motor',
		power: 'Potência',
		transmission: 'Tipo de transmissão',
		drivetrain: 'Tração',
		city: 'Cidade',
		hwy: 'Estrada',
		range: 'Autonomia estimada',
		battery: 'Capacidade da bateria',
		charging: 'Carregamento rápido',
		chargingValue: '10-80% em cerca de 30 min',
		aeb: 'Frenagem automática de emergência',
		acc: 'Piloto automático adaptativo',
		blind: 'Monitoramento de ponto cego',
		lane: 'Assistente de permanência em faixa',
		surround: 'Câmera de visão 360°',
		standard: 'Padrão',
		notAvailable: 'Não disponível',
		heated: 'Bancos dianteiros aquecidos',
		screen: 'Tamanho da tela sensível ao toque',
		warranty: 'Garantia básica',
		warrantyValue: '4 anos / 50.000 milhas',
		pt: true,
	},
} as const;

function featuresFor(locale: Locale, spec: VersionSpec): CatalogFeature[] {
	const t = L[locale];
	const electric = spec.battery !== undefined;
	const yes = t.standard;
	const no = t.notAvailable;
	const out: CatalogFeature[] = [
		{ categoryId: 10, category: 'Engine', feature: t.engine, content: t.pt ? spec.enginePt : spec.engine },
		{ categoryId: 10, category: 'Engine', feature: t.power, content: spec.power },
		{
			categoryId: 11,
			category: 'Transmission',
			feature: t.transmission,
			content: t.pt ? spec.transmissionPt : spec.transmissionType,
		},
		{ categoryId: 11, category: 'Transmission', feature: t.drivetrain, content: spec.drivenWheels },
		{ categoryId: 12, category: 'Fuel Economy', feature: t.city, content: spec.city },
		{ categoryId: 12, category: 'Fuel Economy', feature: t.hwy, content: spec.hwy },
		{ categoryId: 13, category: 'Safety & Driver Assist', feature: t.aeb, content: yes },
		{ categoryId: 13, category: 'Safety & Driver Assist', feature: t.blind, content: yes },
		{ categoryId: 13, category: 'Safety & Driver Assist', feature: t.lane, content: spec.assistTier >= 2 ? yes : no },
		{ categoryId: 13, category: 'Safety & Driver Assist', feature: t.acc, content: spec.assistTier >= 2 ? yes : no },
		{
			categoryId: 13,
			category: 'Safety & Driver Assist',
			feature: t.surround,
			content: spec.assistTier >= 3 ? yes : no,
		},
		{
			categoryId: 14,
			category: 'Comfort & Convenience',
			feature: t.heated,
			content: spec.assistTier >= 2 ? yes : no,
		},
		{
			categoryId: 15,
			category: 'Infotainment',
			feature: t.screen,
			content: spec.assistTier >= 3 ? '12.3 in' : '10.1 in',
		},
		{ categoryId: 16, category: 'Warranty', feature: t.warranty, content: t.warrantyValue },
	];
	if (electric) {
		out.push(
			{ categoryId: 17, category: 'Hybrid & Electric', feature: t.range, content: spec.range ?? '' },
			{ categoryId: 17, category: 'Hybrid & Electric', feature: t.battery, content: spec.battery ?? '' },
			{ categoryId: 17, category: 'Hybrid & Electric', feature: t.charging, content: t.chargingValue },
		);
	}
	return out;
}

function featuresByVehicle(locale: Locale): CatalogFeatures {
	return Object.fromEntries(catalogVersions.map((v, i) => [v.vehicleId, featuresFor(locale, versionSpecs[i])]));
}

/** Category names stay in English in every locale: the comparison tool maps them to widget categories. */
export const catalogFeatures: Record<Locale, CatalogFeatures> = {
	'en-US': featuresByVehicle('en-US'),
	'pt-BR': featuresByVehicle('pt-BR'),
};
