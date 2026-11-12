import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyBrandTokens } from './brand-tokens.js';

function brandWithTheme(light: Record<string, string>, dark: Record<string, string>, primaryColor?: string) {
	return { id: 'testmotors', name: 'Example Motors', theme: { primaryColor, css: { light, dark } } };
}

describe('brand UI accents', () => {
	const properties = new Map<string, string>();
	beforeEach(() => {
		properties.clear();
		properties.set('--color-background-info', '#host-blue');
		properties.set('--color-background-warning', '#orange');
		vi.stubGlobal('document', {
			documentElement: {
				style: {
					setProperty: (name: string, value: string) => properties.set(name, value),
				},
			},
		});
	});
	afterEach(() => vi.unstubAllGlobals());

	it.each([
		['light', '#1451B5'],
		['dark', '#4C9AFF'],
	] as const)('uses the configured %s accent for preferred/selection/focus colors', (theme, expected) => {
		vi.stubGlobal('window', {
			__OPEN_AUTO_CONFIG__: {
				brand: brandWithTheme({ '--brand-ui-accent': '#1451B5' }, { '--brand-ui-accent': '#4C9AFF' }),
			},
		});
		applyBrandTokens(theme);
		for (const property of [
			'--brand-ui-accent',
			'--color-background-info',
			'--color-border-info',
			'--color-text-info',
			'--color-ring-primary',
		]) {
			expect(properties.get(property)).toBe(expected);
		}
		expect(properties.get('--color-background-warning')).toBe('#orange');
	});

	it('preserves host info/focus colors when the pack defines no UI accent', () => {
		vi.stubGlobal('window', {
			__OPEN_AUTO_CONFIG__: { brand: brandWithTheme({ '--brand': '#112233' }, {}, '#112233') },
		});
		applyBrandTokens('light');
		expect(properties.get('--brand-ui-accent')).toBeUndefined();
		expect(properties.get('--brand')).toBe('#112233');
		expect(properties.get('--color-background-info')).toBe('#host-blue');
		expect(properties.has('--color-ring-primary')).toBe(false);
	});

	it('allows an independent accent and explicit semantic overrides', () => {
		vi.stubGlobal('window', {
			__OPEN_AUTO_CONFIG__: {
				brand: brandWithTheme(
					{ '--brand': '#111111', '--brand-ui-accent': '#123456', '--color-text-info': '#234567' },
					{},
				),
			},
		});
		applyBrandTokens('light');
		expect(properties.get('--color-background-info')).toBe('#123456');
		expect(properties.get('--color-text-info')).toBe('#234567');
	});
});
