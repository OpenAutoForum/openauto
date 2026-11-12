export function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function titleCase(input?: string): string | undefined {
	if (!input) return input;
	return input
		.replace(/[_-]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.split(' ')
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
		.join(' ');
}

export function joinNonEmpty(parts: Array<string | undefined>, separator = ' '): string | undefined {
	const filtered = parts.filter(Boolean) as string[];
	return filtered.length ? filtered.join(separator) : undefined;
}

export function pickFirstString(...candidates: unknown[]): string | undefined {
	for (const c of candidates) {
		if (typeof c === 'string' && c.trim()) return c;
	}
	return undefined;
}

export function pickFirstNumber(...candidates: unknown[]): number | undefined {
	for (const c of candidates) {
		if (typeof c === 'number' && Number.isFinite(c)) return c;
	}
	return undefined;
}

export function asArray<T = Record<string, unknown>>(value: unknown): T[] {
	return Array.isArray(value) ? (value as T[]) : [];
}
