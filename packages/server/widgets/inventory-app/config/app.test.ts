import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resolveInventoryAppConfig } from './app.js';

describe('resolveInventoryAppConfig', () => {
	const originalWindow = global.window;
	let mockWindow: typeof window;

	beforeEach(() => {
		mockWindow = {
			...originalWindow,
		} as typeof window;
		(global as unknown as { window: typeof window }).window = mockWindow;
	});

	afterEach(() => {
		(global as unknown as { window: typeof window }).window = originalWindow;
	});

	it('uses default formatter options when no config is present', () => {
		(mockWindow as unknown as { __OPEN_AUTO_CONFIG__?: unknown }).__OPEN_AUTO_CONFIG__ = undefined;
		const config = resolveInventoryAppConfig();
		expect(config.formatter.locale).toBe('en-US');
		expect(config.formatter.currencyCode).toBe('USD');
		expect(config.formatter.distanceUnit).toBe('mi');
	});

	it('uses es-MX locale to derive MXN/km/24-hour semantics', () => {
		(
			mockWindow as unknown as {
				__OPEN_AUTO_CONFIG__?: {
					brand?: { id?: string; name?: string };
					locale?: string;
				};
			}
		).__OPEN_AUTO_CONFIG__ = {
			brand: { id: 'testmotors', name: 'Example Motors' },
			locale: 'es-MX',
		};
		const config = resolveInventoryAppConfig();
		expect(config.formatter.locale).toBe('es-MX');
		expect(config.formatter.currencyCode).toBe('MXN');
		expect(config.formatter.distanceUnit).toBe('km');
	});

	it('defaults brand.id and brand.name to empty strings when config is absent', () => {
		(mockWindow as unknown as { __OPEN_AUTO_CONFIG__?: unknown }).__OPEN_AUTO_CONFIG__ = undefined;
		const config = resolveInventoryAppConfig();
		expect(config.brand.id).toBe('');
		expect(config.brand.name).toBe('');
	});
});

it('uses the real server defaultLocale and market payload without requiring a forced locale', () => {
	const previous = global.window;
	(global as unknown as { window: unknown }).window = {
		__OPEN_AUTO_CONFIG__: {
			brand: { id: 'testmotors', name: 'Example Motors' },
			defaultLocale: 'pt-BR',
			market: { country: 'BR', currency: 'BRL', distanceUnit: 'km' },
		},
	};
	try {
		const config = resolveInventoryAppConfig();
		expect(config.formatter).toEqual({
			locale: 'pt-BR',
			currencyCode: 'BRL',
			distanceUnit: 'km',
		});
		expect(config.marketLocale).toBe('pt-BR');
		(global.window as unknown as { __OPEN_AUTO_CONFIG__: { locale: string } }).__OPEN_AUTO_CONFIG__.locale = 'en-US';
		const english = resolveInventoryAppConfig();
		expect(english.formatter.locale).toBe('en-US');
		expect(english.formatter.currencyCode).toBe('BRL');
		expect(english.marketLocale).toBe('pt-BR');
	} finally {
		(global as unknown as { window: unknown }).window = previous;
	}
});
