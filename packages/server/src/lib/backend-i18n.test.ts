import { describe, expect, it } from 'vitest';
import { backendMessage, backendMessages } from './backend-i18n.js';

describe('backend messages', () => {
	it('keeps catalog keys in parity', () => {
		const keys = Object.keys(backendMessages['en-US']).sort();
		for (const catalog of Object.values(backendMessages)) {
			expect(Object.keys(catalog).sort()).toEqual(keys);
			for (const value of Object.values(catalog)) expect(value.length).toBeGreaterThan(0);
		}
	});

	it('normalizes aliases and substitutes literal values without interpreting templates in values', () => {
		expect(backendMessage('oauth.signIn', 'PT_br')).toBe('Entrar');
		expect(backendMessage('dealer.nearest', 'pt', { count: 3, distance: '1,2 km' })).toContain('1,2 km');
		expect(backendMessage('dealer.description', 'en', { cities: '{count}' })).toContain('{count}');
		expect(backendMessage('oauth.signIn', 'fr')).toBe('Sign In');
	});

	it('interpolates the brand name in simulated-inventory strings of every locale', () => {
		for (const locale of ['en-US', 'pt-BR', 'es-MX']) {
			for (const key of ['capabilities.simulatedInventory', 'capabilities.read.simulatedInventory'] as const) {
				expect(backendMessage(key, locale, { brand: 'Example Motors' })).toContain('Example Motors');
				expect(backendMessages[locale as 'en-US'][key]).toContain('{brand}');
			}
		}
		expect(backendMessage('capabilities.simulatedInventory', 'en-US', { brand: 'Example Motors' })).toBe(
			'Simulated inventory and prices for the Example Motors demo',
		);
	});
});
