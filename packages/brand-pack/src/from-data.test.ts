import { describe, expect, it } from 'vitest';
import { advisors, services as defaultServices } from './defaults/index.js';
import { validConfig } from './fixture.test-util.js';
import type { CatalogFeatures, Customer, Dealer, InventoryVehicle, VehicleWithEngine } from './index.js';
import { fromData, loadBrandPack } from './index.js';

const address = { street: '1 Main St', city: 'Springfield', state: 'IL', zipCode: '00000', country: 'US' };
const dealer = (id: string): Dealer => ({
	id,
	name: `Dealer ${id}`,
	brand: 'Example',
	address,
	location: { latitude: 0, longitude: 0 },
	phone: '555-0100',
});
const customer: Customer = { id: 'C1', firstName: 'Pat', lastName: 'Doe', email: 'pat@example.com' };
const gas: VehicleWithEngine = {
	vin: 'VIN-GAS',
	customerId: 'C1',
	make: 'Example',
	model: 'A',
	year: 2024,
	engineType: 'gas',
};
const ev: VehicleWithEngine = { ...gas, vin: 'VIN-EV', engineType: 'electric' };
const lot = { vehicleKey: 'K1', vin: 'V1' } as InventoryVehicle;

describe('fromData', () => {
	it('creates no inventory provider when inventory data is absent', () => {
		const p = fromData({ dealers: [dealer('D1')] });
		expect(p.inventory).toBeUndefined();
		expect(p.catalog).toBeUndefined();
		expect(p.customers).toBeUndefined();
		expect(p.dealers).toBeDefined();
		expect(p.scheduling).toBeUndefined();
		expect(p.identity).toBeUndefined();
		expect(p.service).toBeDefined();
	});

	it('inventorySellers falls back to dealers', async () => {
		const d = [dealer('D1')];
		expect(await fromData({ dealers: d }).dealers?.inventorySellers()).toEqual(d);
		const s = [dealer('S1')];
		const p = fromData({ dealers: d, inventorySellers: s }).dealers;
		expect(await p?.inventorySellers()).toEqual(s);
		expect(await p?.serviceDealers()).toEqual(d);
	});

	it('findByKey and vehicleByVin return undefined for unknown keys', async () => {
		const p = fromData({ customers: [customer], vehicles: [gas], inventory: [lot] });
		expect(await p.inventory?.findByKey('K1')).toBe(lot);
		expect(await p.inventory?.findByKey('nope')).toBeUndefined();
		expect(await p.customers?.vehicleByVin('VIN-GAS')).toBe(gas);
		expect(await p.customers?.vehicleByVin('nope')).toBeUndefined();
		expect(await p.customers?.findById('nope')).toBeUndefined();
		expect(await p.customers?.vehiclesByCustomerId('C1')).toEqual([gas]);
	});

	it('isServiceCompatible is false for a combustion-only service on an EV and true otherwise', async () => {
		const p = fromData({
			vehicles: [gas, ev],
			services: [
				{ opCodeID: 'OIL', opCodeDescription: 'Oil', requiresCombustionEngine: true },
				{ opCodeID: 'TIRE', opCodeDescription: 'Tire' },
			],
		}).service;
		expect(await p?.isServiceCompatible('OIL', 'VIN-EV')).toBe(false);
		expect(await p?.isServiceCompatible('OIL', 'VIN-GAS')).toBe(true);
		expect(await p?.isServiceCompatible('TIRE', 'VIN-EV')).toBe(true);
		expect(await p?.isServiceCompatible('OIL')).toBe(true);
		expect(await p?.isServiceCompatible('OIL', 'unknown')).toBe(true);
	});

	it('services(locale) localizes and falls back to defaults when data.services is absent', async () => {
		const p = fromData({}).service;
		expect(await p?.services('en-US')).toEqual(defaultServices);
		const pt = await p?.services('pt-BR');
		expect(pt?.[0]?.opCodeDescription).toBe('Troca de Óleo Sintético');
		expect(await p?.advisors()).toEqual(advisors);
		expect((await p?.transportOptions('pt-BR'))?.[0]?.name).toBe('Transporte Próprio');
		expect((await p?.services('es-MX'))?.[0]?.opCodeDescription).toBe('Cambio de Aceite Sintético');
		expect((await p?.transportOptions('es-MX'))?.[0]?.name).toBe('Transporte Propio');
		expect((await p?.services('en-US'))?.[0]?.opCodeDescription).toBe('Synthetic Oil Change');
	});

	it('catalog features fall back to defaultLocale, then the first entry', async () => {
		const f = (n: number): CatalogFeatures => ({ 1: [{ categoryId: n, category: 'c', feature: 'f', content: 'x' }] });
		const data = { models: [], versions: [], imageUrls: { 1: 'u' }, features: { 'en-US': f(1), 'de-DE': f(2) } };
		const c = fromData({ catalog: data }, { defaultLocale: 'en-US' }).catalog;
		expect(await c?.features('de-DE')).toEqual(f(2));
		expect(await c?.features('pt-BR')).toEqual(f(1));
		expect(await c?.imageUrls()).toEqual({ 1: 'u' });
		const c2 = fromData({ catalog: data }).catalog;
		expect(await c2?.features('pt-BR')).toEqual(f(1));
		expect(await fromData({ catalog: { ...data, features: {} } }).catalog?.features('en-US')).toEqual({});
	});

	it('a pack built with fromData passes loadBrandPack for all three modules', () => {
		const providers = fromData({
			customers: [customer],
			vehicles: [gas],
			dealers: [dealer('D1')],
			inventory: [lot],
			catalog: { models: [], versions: [], imageUrls: {}, features: {} },
		});
		const loaded = loadBrandPack({ apiVersion: 1, config: validConfig(), providers });
		expect(loaded.modules).toEqual(['serviceScheduler', 'inventory', 'productComparison']);
	});
});
