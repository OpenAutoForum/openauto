import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { activatePack, resetActivePack } from '../pack/active-pack.js';
import { testPack } from '../test-support/test-pack.js';
import { getLocaleConfig, getMarketConfig, normalizeLocale, resolveLocale } from './locale-config.js';
import {
	extractRequestContext,
	getToken,
	getUserId,
	hasScope,
	type ToolRequestContext,
	withConversationLocale,
} from './request-context.js';

/** Builds the v2 tool handler context shape: request `_meta` under `mcpReq`, auth under `http.authInfo`. */
const withMeta = (_meta: Record<string, unknown>): ToolRequestContext => ({ mcpReq: { _meta } });
const empty: ToolRequestContext = { mcpReq: {} };

const brazil = {
	defaultLocale: 'pt-BR',
	market: {
		country: 'BR',
		currency: 'BRL',
		distanceUnit: 'km',
		odometerUnit: 'km',
		timezone: 'America/Sao_Paulo',
	},
} as const;

describe('shared locale resolution', () => {
	beforeEach(() => resetActivePack());
	afterEach(() => resetActivePack());

	const activate = (locale?: string, pack = testPack) =>
		activatePack(pack, { baseUrl: 'http://localhost:3200', locale });
	const brazilPack = {
		...testPack,
		config: { ...testPack.config, defaultLocale: 'pt-BR' },
	};

	it('prefers host metadata locale, then openai/locale', () => {
		expect(extractRequestContext(withMeta({ locale: 'es-MX', 'openai/locale': 'en-US' })).locale).toBe('es-MX');
		expect(extractRequestContext(withMeta({ 'openai/locale': 'PT_br' })).locale).toBe('pt-BR');
	});
	it('conversation language wins over host and forced deployment without leaking across requests', () => {
		activate('es-MX');
		const original = withMeta({ locale: 'en-US', 'openai/locale': 'en-US' });
		const scoped = withConversationLocale(original, 'pt-BR');
		expect(extractRequestContext(scoped).locale).toBe('pt-BR');
		expect(extractRequestContext(original).locale).toBe('es-MX');
		expect(original.mcpReq._meta).not.toHaveProperty('openauto/conversationLocale');
		expect(withConversationLocale(original, 'fr-FR')).toBe(original);
	});
	it('normalizes language aliases and casing to supported locales', () => {
		for (const alias of ['pt', 'PT-br', 'pt_BR', 'pt-PT']) expect(normalizeLocale(alias)).toBe('pt-BR');
		for (const alias of ['en', 'EN_us', 'en-GB']) expect(normalizeLocale(alias)).toBe('en-US');
		for (const alias of ['es', 'ES_mx', 'es-ES']) expect(normalizeLocale(alias)).toBe('es-MX');
		expect(normalizeLocale('fr-FR')).toBeUndefined();
	});
	it('preserves mandatory runtime override above host and defaults', () => {
		activate('ES_mx', brazilPack);
		expect(resolveLocale('en-US', brazil)).toBe('es-MX');
	});
	it('host overrides the Brazilian default but not market units or currency', () => {
		expect(resolveLocale(undefined, brazil)).toBe('pt-BR');
		expect(resolveLocale('en-US', brazil)).toBe('en-US');
		for (const locale of ['pt-BR', 'en-US']) {
			expect(getLocaleConfig(locale, brazil)).toMatchObject({
				currency: 'BRL',
				distanceUnit: 'km',
			});
			expect(getMarketConfig(locale, brazil)).toEqual(brazil.market);
		}
	});
	it('uses the active pack default locale when there is no host locale', () => {
		activate(undefined, brazilPack);
		expect(resolveLocale()).toBe('pt-BR');
		expect(resolveLocale('en')).toBe('en-US');
		expect(extractRequestContext(empty).locale).toBe('pt-BR');
		expect(getMarketConfig('pt-BR')).toEqual(testPack.config.market);
	});
	it('unsupported/blank values fall through consistently; malformed metadata is safe', () => {
		activate('fr-FR');
		expect(resolveLocale('de-DE', brazil)).toBe('pt-BR');
		expect(extractRequestContext({ mcpReq: { _meta: null } } as unknown as ToolRequestContext).locale).toBe('en-US');
		expect(extractRequestContext(withMeta({ locale: 'fr', 'openai/locale': 'es' })).locale).toBe('es-MX');
	});
	it('reads fresh host context rather than caching requests', () => {
		activate(undefined, brazilPack);
		expect(extractRequestContext(empty).locale).toBe('pt-BR');
		expect(extractRequestContext(withMeta({ locale: 'en-US' })).locale).toBe('en-US');
	});
	it('retains legacy language-derived units on unconfigured markets', () => {
		expect(getLocaleConfig('es-ES', {})).toMatchObject({
			currency: 'MXN',
			distanceUnit: 'km',
		});
		expect(getLocaleConfig('en', {})).toMatchObject({
			currency: 'USD',
			distanceUnit: 'mi',
		});
	});
});

describe('request auth context', () => {
	const signedIn: ToolRequestContext = {
		mcpReq: {},
		http: { authInfo: { token: 'demo-token', clientId: 'customer-1', scopes: ['profile', 'scheduling'] } },
	};

	it('reads the user, token and scopes from http.authInfo', () => {
		expect(getUserId(signedIn)).toBe('customer-1');
		expect(getToken(signedIn)).toBe('demo-token');
		expect(hasScope(signedIn, 'scheduling')).toBe(true);
		expect(hasScope(signedIn, 'vehicles')).toBe(false);
	});
	it('is anonymous without http.authInfo', () => {
		expect(getUserId(empty)).toBeNull();
		expect(getToken(empty)).toBeUndefined();
		expect(hasScope(empty, 'profile')).toBe(false);
	});
	it('keeps the auth context when scoping the conversation locale', () => {
		const scoped = withConversationLocale(signedIn, 'pt-BR');
		expect(getUserId(scoped)).toBe('customer-1');
		expect(extractRequestContext(scoped).locale).toBe('pt-BR');
	});
});
