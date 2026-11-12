import { describe, expect, it } from 'vitest';
import { resolveLocalized } from './index.js';

describe('resolveLocalized', () => {
	const value = { 'en-US': 'Hello', 'pt-BR': 'Ola' };

	it('returns the requested locale when present', () => {
		expect(resolveLocalized(value, 'pt-BR', 'en-US')).toBe('Ola');
	});

	it('falls back locale -> defaultLocale -> first value -> undefined', () => {
		expect(resolveLocalized(value, 'fr-FR', 'en-US')).toBe('Hello');
		expect(resolveLocalized({ 'pt-BR': 'Ola' }, 'fr-FR', 'en-US')).toBe('Ola');
		expect(resolveLocalized({}, 'fr-FR', 'en-US')).toBeUndefined();
		expect(resolveLocalized(undefined, 'fr-FR', 'en-US')).toBeUndefined();
	});

	it('skips empty strings', () => {
		expect(resolveLocalized({ 'fr-FR': '', 'en-US': 'Hello' }, 'fr-FR', 'en-US')).toBe('Hello');
	});
});
