import { describe, expect, it } from 'vitest';
import { budgetValidationError, parseLocaleBudget } from './locale-budget.js';

describe('locale budget input', () => {
	it.each([
		['pt-BR', '100.000,50', 100000.5],
		['pt-BR', '100000,50', 100000.5],
		['en-US', '100,000.50', 100000.5],
		['es-MX', '100,000.50', 100000.5],
		['pt-BR', '100.000', 100000],
		['en-US', '100000', 100000],
		['pt-BR', '0', 0],
	] as const)('parses %s amount %s without changing its magnitude', (locale, input, expected) => {
		expect(parseLocaleBudget(input, locale)).toBe(expected);
	});
	it.each([
		'100,000.50',
		'10.00,50',
		'100.000,',
		'-1',
		'Infinity',
		'1e5',
		'R$ 100',
		'100000,501',
	])('rejects malformed Brazilian input %s', (input) => {
		expect(parseLocaleBudget(input, 'pt-BR')).toBeNull();
	});
	it('distinguishes clearing, malformed input and an inconsistent price range', () => {
		expect(parseLocaleBudget('  ', 'pt-BR')).toBeUndefined();
		expect(budgetValidationError('1.000,00', 'pt-BR', 2000)).toBe('range');
		expect(budgetValidationError('2.000,00', 'pt-BR', 2000)).toBeUndefined();
		expect(budgetValidationError('invalid', 'pt-BR')).toBe('format');
	});
});
