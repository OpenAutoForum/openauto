import { describe, expect, it } from 'vitest';
import { appointmentServiceLabel, resolveServiceNames, resolveTransportName } from './formatting.js';

describe('appointment labels', () => {
	it('preserves localized provider descriptions and canonical technical codes', () => {
		expect(
			appointmentServiceLabel({
				opCodeID: 'SVC-001',
				serviceOperationsDescription: 'Troca de óleo',
			}),
		).toBe('Troca de óleo');
		expect(
			resolveServiceNames(
				['SVC-001', 'SVC-002', 'UNKNOWN'],
				[
					{
						opCodeID: 'SVC-001',
						serviceOperationsDescription: 'Troca de óleo',
					},
				],
				[{ opCodeID: 'SVC-002', opCodeDescription: 'Inspeção' }],
			),
		).toBe('Troca de óleo, Inspeção, UNKNOWN');
	});
	it('does not invent a transport name or service when there is no selection', () => {
		expect(resolveServiceNames([], [], [])).toBe('');
		expect(resolveTransportName(undefined, [], 'Old transport')).toBeUndefined();
		expect(resolveTransportName('SHUTTLE', [{ code: 'SHUTTLE', name: 'Traslado' }], 'Old transport')).toBe('Traslado');
	});
});
