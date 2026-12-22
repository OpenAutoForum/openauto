import { toBrowserConfig } from '@openautoforum/brand-pack';
import { testPack } from '../../src/test-support/test-pack.js';

/** Fictional BRL market used by the scheduler fixtures; prices are BRL, not converted USD. */
export const market = {
	country: 'BR',
	currency: 'BRL',
	distanceUnit: 'km',
	odometerUnit: 'km',
	timezone: 'America/Sao_Paulo',
} as const;

/**
 * The test pack's browser allowlist (what the server serializes into widget HTML), moved to the BRL market and
 * given a widget notice, so brand-dependent widget behaviour is driven by generic config fields only.
 */
export const testBrand = toBrowserConfig({
	...testPack.config,
	defaultLocale: 'pt-BR',
	locales: ['pt-BR', 'en-US', 'es-MX'],
	market,
	notices: {
		widget: {
			'pt-BR': 'Demo independente Example Motors.',
			'en-US': 'Independent Example Motors demo.',
			'es-MX': 'Demo independiente Example Motors.',
		},
	},
});
