import { describe, expect, it } from 'vitest';
import { isSupportedLocale, localeLanguage, SUPPORTED_LANGUAGES } from './locales.js';

describe('supported locales', () => {
	it('lists the server UI languages', () => {
		expect(SUPPORTED_LANGUAGES).toEqual(['en', 'es', 'pt']);
	});

	it('matches on the primary language subtag', () => {
		expect(localeLanguage(' PT_br ')).toBe('pt');
		for (const locale of ['en', 'en-US', 'es-MX', 'es-ES', 'pt-BR', 'pt-PT'])
			expect(isSupportedLocale(locale)).toBe(true);
		for (const locale of ['fr-FR', 'de', 'xx-YY', '', 42]) expect(isSupportedLocale(locale)).toBe(false);
	});
});
