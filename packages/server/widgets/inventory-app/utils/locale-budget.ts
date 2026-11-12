/** Parse a monetary amount using this market's decimal and grouping separators.
 * Empty clears the limit; malformed input is null rather than silently changing magnitude.
 */
export function parseLocaleBudget(input: string, locale: string): number | undefined | null {
	const value = input.trim();
	if (!value) return undefined;
	const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
	const group = parts.find((part) => part.type === 'group')?.value ?? ',';
	const decimal = parts.find((part) => part.type === 'decimal')?.value ?? '.';
	const escapePattern = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const integer = `(?:\\d+|\\d{1,3}(?:${escapePattern(group)}\\d{3})+)`;
	if (!new RegExp(`^${integer}(?:${escapePattern(decimal)}\\d{1,2})?$`).test(value)) return null;
	const number = Number(value.split(group).join('').replace(decimal, '.'));
	return Number.isFinite(number) && number >= 0 ? number : null;
}

export function budgetValidationError(
	input: string,
	locale: string,
	minPrice?: number,
): 'format' | 'range' | undefined {
	const value = parseLocaleBudget(input, locale);
	if (value === null) return 'format';
	if (value !== undefined && minPrice !== undefined && value < minPrice) return 'range';
	return undefined;
}
