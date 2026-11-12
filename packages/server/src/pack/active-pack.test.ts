import { BrandPackError } from '@openauto/brand-pack';
import { afterEach, describe, expect, it } from 'vitest';
import { testPack } from '../test-support/test-pack.js';
import {
	activatePack,
	getActivePack,
	getPackConfig,
	getProviders,
	getRuntime,
	getSchedulingStore,
	hasActivePack,
	requireProvider,
	resetActivePack,
} from './active-pack.js';

const runtime = { baseUrl: 'http://localhost:3200' };

afterEach(() => resetActivePack());

describe('active pack', () => {
	it('getActivePack throws the documented message before activation', () => {
		expect(() => getActivePack()).toThrow('No active brand pack: call createApp(pack, runtime) first');
		expect(() => getRuntime()).toThrow('No active brand pack');
		expect(hasActivePack()).toBe(false);
	});

	it('activates the pack and exposes config, providers and runtime', () => {
		const loaded = activatePack(testPack, runtime);
		expect(getActivePack()).toBe(loaded);
		expect(getPackConfig().id).toBe('testmotors');
		expect(getProviders()).toBe(testPack.providers);
		expect(requireProvider('customers')).toBe(testPack.providers.customers);
		expect(loaded.modules).toEqual(['serviceScheduler', 'inventory', 'productComparison']);
		expect(getRuntime()).toMatchObject({
			baseUrl: 'http://localhost:3200',
			modules: loaded.modules,
			dealerSearchScope: { kind: 'radius', maxMiles: 50 },
			jsonResponse: false,
			jwtSecret: 'mock-jwt-secret-for-demo-only',
		});
		expect(hasActivePack()).toBe(true);
	});

	it('activatePack with modules "inventory" narrows enabled modules', () => {
		const loaded = activatePack(testPack, { ...runtime, modules: 'inventory' });
		expect(loaded.modules).toEqual(['inventory']);
		expect(getRuntime().modules).toEqual(['inventory']);
		expect(activatePack(testPack, { ...runtime, modules: [' inventory '.trim() as 'inventory'] }).modules).toEqual([
			'inventory',
		]);
		expect(activatePack(testPack, { ...runtime, modules: ' inventory , productComparison ' }).modules).toEqual([
			'inventory',
			'productComparison',
		]);
	});

	it('modules from runtime that the pack lacks fail with MODULE_NOT_IN_PACK', () => {
		const narrow = { ...testPack, config: { ...testPack.config, modules: ['inventory' as const] } };
		expect(() => activatePack(narrow, { ...runtime, modules: 'serviceScheduler' })).toThrow(
			expect.objectContaining({ name: 'BrandPackError', code: 'MODULE_NOT_IN_PACK' }),
		);
		try {
			activatePack(narrow, { ...runtime, modules: 'serviceScheduler' });
		} catch (error) {
			expect(error).toBeInstanceOf(BrandPackError);
			expect((error as Error).message).toContain('serviceScheduler');
		}
		expect(hasActivePack()).toBe(false);
	});

	it.each([
		'',
		' ',
		'unknown',
		'inventory,',
		',inventory',
		'inventory,inventory',
		'Inventory',
	])('rejects invalid module configuration %j', (modules) => {
		expect(() => activatePack(testPack, { ...runtime, modules })).toThrow(/OPEN_AUTO_MODULES/);
	});

	it('requireProvider names the missing provider', () => {
		activatePack({ ...testPack, providers: { ...testPack.providers, identity: undefined } }, runtime);
		expect(() => requireProvider('identity')).toThrow(/identity/);
	});

	it('parses the dealer search scope', () => {
		activatePack(testPack, { ...runtime, dealerSearchScope: 'country:us', jsonResponse: true });
		expect(getRuntime().dealerSearchScope).toEqual({ kind: 'country', countryCode: 'US' });
		expect(getRuntime().jsonResponse).toBe(true);
	});

	it('falls back to an in-memory scheduling store, one per activation, unless the pack supplies one', async () => {
		activatePack(testPack, runtime);
		const store = getSchedulingStore();
		expect(getSchedulingStore()).toBe(store);
		const booking = {
			dealerId: 'TD001',
			appointmentDate: '2026-06-15',
			appointmentTime: '09:00',
			customer: { identifier: 'c1', name: { firstName: 'A', lastName: 'B' } },
			vehicle: { vin: 'TESTVIN0000000001' },
			serviceOperations: [{ opCodeID: 'OIL-CHANGE' }],
		};
		const created = await store.create(booking);
		activatePack(testPack, runtime);
		expect(getSchedulingStore()).not.toBe(store);
		expect(await getSchedulingStore().getById(created.appointmentId)).toBeUndefined();

		const custom = {} as ReturnType<typeof getSchedulingStore>;
		activatePack({ ...testPack, providers: { ...testPack.providers, scheduling: custom } }, runtime);
		expect(getSchedulingStore()).toBe(custom);
	});

	it('resetActivePack clears the active pack', () => {
		activatePack(testPack, runtime);
		resetActivePack();
		expect(() => getPackConfig()).toThrow('No active brand pack');
	});
});
