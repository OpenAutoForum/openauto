import { describe, expect, it } from 'vitest';
import { formatComparisonPrice } from './copy.js';

describe('comparison prices', () => {
	it('keeps BRL for a Brazil catalog displayed in English', () =>
		expect(formatComparisonPrice(169900, 'en-US', 'BRL')).toBe('R$169,900.00'));
	it('preserves legacy USD and Portuguese formatting', () => {
		expect(formatComparisonPrice(169900, 'en-US')).toBe('$169,900.00');
		expect(formatComparisonPrice(169900, 'pt-BR', 'BRL')).toContain('169.900,00');
	});
});
