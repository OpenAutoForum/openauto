import { describe, expect, it } from 'vitest';
import { CliError } from './errors.js';
import { assertNodeVersion } from './node-version.js';

describe('assertNodeVersion', () => {
	it('assertNodeVersion rejects 22.12.0 with the documented message', () => {
		expect(() => assertNodeVersion('22.12.0')).toThrow(CliError);
		expect(() => assertNodeVersion('22.12.0')).toThrow('Open Auto needs Node >= 22.13.0 (found 22.12.0)');
	});

	it('accepts the minimum and newer versions, with or without a leading v', () => {
		expect(() => assertNodeVersion('22.13.0')).not.toThrow();
		expect(() => assertNodeVersion('v24.1.0')).not.toThrow();
		expect(() => assertNodeVersion('23.0.0', '22.13.0')).not.toThrow();
		expect(() => assertNodeVersion('20.19.5')).toThrow('(found 20.19.5)');
	});
});
