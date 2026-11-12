import { afterEach, describe, expect, it } from 'vitest';
import { activatePack, resetActivePack } from '../pack/active-pack.js';
import { testPack } from '../test-support/test-pack.js';
import {
	ALL_MODULES,
	getEnabledModules,
	needsCustomerAndDealerTools,
	OpenAutoModuleSchema,
	parseModules,
} from './modules.js';

afterEach(() => resetActivePack());

const baseUrl = 'http://localhost:3200';

describe('module configuration', () => {
	it('exports the canonical Zod enum', () => expect(OpenAutoModuleSchema.options).toEqual(ALL_MODULES));

	it('enables every pack module by default and narrows through the runtime', () => {
		activatePack(testPack, { baseUrl });
		expect(getEnabledModules()).toEqual(ALL_MODULES);
		activatePack(testPack, { baseUrl, modules: ' inventory , productComparison ' });
		expect(getEnabledModules()).toEqual(['inventory', 'productComparison']);
	});

	it('parses arrays and comma-separated strings; undefined means pack default', () => {
		expect(parseModules(undefined)).toBeUndefined();
		expect(parseModules(['inventory'])).toEqual(['inventory']);
		expect(parseModules('serviceScheduler,inventory')).toEqual(['serviceScheduler', 'inventory']);
	});

	it.each([
		'',
		' ',
		'unknown',
		'inventory,',
		',inventory',
		'inventory,inventory',
		'Inventory',
		'serviceScheduler,unknown',
	])('rejects invalid explicit configuration %j', (value) => {
		expect(() => parseModules(value)).toThrow(/OPEN_AUTO_MODULES/);
	});

	it('rejects an empty module array', () => {
		expect(() => parseModules([])).toThrow(/OPEN_AUTO_MODULES/);
	});

	it('only the comparison module skips customer and dealer tools', () => {
		expect(needsCustomerAndDealerTools(['productComparison'])).toBe(false);
		expect(needsCustomerAndDealerTools(['inventory'])).toBe(true);
		expect(needsCustomerAndDealerTools(['serviceScheduler', 'productComparison'])).toBe(true);
	});
});
