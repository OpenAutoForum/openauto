import { describe, expect, it } from 'vitest';
import { formatSnapshotDate } from './InventorySnapshotNotice.js';

describe('formatSnapshotDate', () => {
	it('formats a date-only snapshot in the conversation locale without shifting the day', () => {
		expect(formatSnapshotDate('2026-03-01', 'en-US')).toBe('March 1, 2026');
		expect(formatSnapshotDate('2026-03-01', 'pt-BR')).toBe('1 de março de 2026');
		expect(formatSnapshotDate('2026-03-01', 'es-MX')).toBe('1 de marzo de 2026');
	});

	it('returns unparsable values unchanged', () => {
		expect(formatSnapshotDate('spring 2026', 'en-US')).toBe('spring 2026');
		expect(formatSnapshotDate('', 'en-US')).toBe('');
		expect(formatSnapshotDate('2026-13-45', 'en-US')).toBe('2026-13-45');
	});
});
