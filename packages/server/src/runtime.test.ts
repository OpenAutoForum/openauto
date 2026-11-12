import { describe, expect, it } from 'vitest';
import { runtimeConfigFromEnv } from './runtime.js';

describe('runtimeConfigFromEnv', () => {
	it('maps env names and defaults BASE_URL from PORT', () => {
		expect(runtimeConfigFromEnv({ PORT: '4100' })).toEqual({ baseUrl: 'http://localhost:4100' });
		expect(runtimeConfigFromEnv({})).toEqual({ baseUrl: 'http://localhost:3200' });
		expect(
			runtimeConfigFromEnv({
				BASE_URL: 'https://demo.example.com',
				PORT: '4100',
				OPEN_AUTO_MODULES: 'inventory,productComparison',
				OPEN_AUTO_LOCALE: 'pt-BR',
				DEALER_SEARCH_SCOPE: 'country:us',
				OPEN_AUTO_JSON_RESPONSE: '1',
			}),
		).toEqual({
			baseUrl: 'https://demo.example.com',
			modules: 'inventory,productComparison',
			locale: 'pt-BR',
			dealerSearchScope: 'country:us',
			jsonResponse: true,
		});
	});

	it('treats an empty locale as unset and any JSON flag other than 1 as off', () => {
		const config = runtimeConfigFromEnv({ OPEN_AUTO_LOCALE: '', OPEN_AUTO_JSON_RESPONSE: 'true' });
		expect(config.locale).toBeUndefined();
		expect(config.jsonResponse).toBeUndefined();
	});

	it('does not read the real process environment when an env is passed', () => {
		const previous = process.env.BASE_URL;
		process.env.BASE_URL = 'https://leak.example.com';
		try {
			expect(runtimeConfigFromEnv({}).baseUrl).toBe('http://localhost:3200');
		} finally {
			if (previous === undefined) delete process.env.BASE_URL;
			else process.env.BASE_URL = previous;
		}
	});
});

describe('runtimeConfigFromEnv empty values and JWT secret', () => {
	it('treats every empty-string env value as unset', () => {
		expect(
			runtimeConfigFromEnv({
				BASE_URL: '',
				PORT: '',
				OPEN_AUTO_MODULES: '',
				OPEN_AUTO_LOCALE: '',
				DEALER_SEARCH_SCOPE: '',
				JWT_SECRET: '',
			}),
		).toEqual({ baseUrl: 'http://localhost:3200' });
	});

	it('reads JWT_SECRET', () => {
		expect(runtimeConfigFromEnv({ JWT_SECRET: 's3cret' }).jwtSecret).toBe('s3cret');
	});
});
