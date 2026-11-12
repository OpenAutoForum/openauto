import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resolveWidgetLocale, useLocale } from './use-display-mode.js';
import { useMCPAppContext } from './use-mcp-app.js';

vi.mock('./use-mcp-app.js', () => ({
	useMCPAppContext: vi.fn(),
}));

const useMCPAppContextMock = vi.mocked(useMCPAppContext);

describe('useLocale', () => {
	const originalWindow = global.window;
	let mockWindow: typeof window & {
		__OPEN_AUTO_CONFIG__?: { locale?: string };
	};

	beforeEach(() => {
		mockWindow = { ...originalWindow } as typeof window;
		(global as unknown as { window: typeof window }).window = mockWindow;
		useMCPAppContextMock.mockReturnValue({
			hostContext: { locale: 'pt-BR' },
		} as unknown as ReturnType<typeof useMCPAppContext>);
	});

	afterEach(() => {
		(global as unknown as { window: typeof window }).window = originalWindow;
		vi.resetAllMocks();
	});

	it('prefers the deployment locale over the host locale', () => {
		mockWindow.__OPEN_AUTO_CONFIG__ = { locale: 'es-MX' };
		expect(useLocale()).toBe('es-MX');
	});

	it('falls back to the host locale when no deployment locale is present', () => {
		mockWindow.__OPEN_AUTO_CONFIG__ = {};
		expect(useLocale()).toBe('pt-BR');
	});

	it.each(['pt-BR', 'en-US', 'es-MX'])('conversation %s wins over forced, host and defaults', (locale) => {
		expect(resolveWidgetLocale('es-MX', 'en-US', 'pt-BR', locale)).toBe(locale);
		useMCPAppContextMock.mockReturnValue({
			hostContext: { locale: 'en-US' },
			toolInput: { conversationLocale: locale },
		} as unknown as ReturnType<typeof useMCPAppContext>);
		mockWindow.__OPEN_AUTO_CONFIG__ = { locale: 'es-MX' };
		expect(useLocale()).toBe(locale);
	});
	it('restores conversation language from the result when input is unavailable', () => {
		useMCPAppContextMock.mockReturnValue({
			hostContext: { locale: 'en-US' },
			toolResult: { structuredContent: { conversationLocale: 'pt-BR' } },
		} as unknown as ReturnType<typeof useMCPAppContext>);
		expect(useLocale()).toBe('pt-BR');
	});
	it('uses a supported result locale when the input language is unsupported', () => {
		useMCPAppContextMock.mockReturnValue({
			hostContext: { locale: 'en-US' },
			toolInput: { conversationLocale: 'fr-FR' },
			toolResult: { structuredContent: { conversationLocale: 'pt-BR' } },
		} as unknown as ReturnType<typeof useMCPAppContext>);
		expect(useLocale()).toBe('pt-BR');
	});
	it('defaults to en-US when neither locale is provided', () => {
		mockWindow.__OPEN_AUTO_CONFIG__ = undefined;
		useMCPAppContextMock.mockReturnValue(null);
		expect(useLocale()).toBe('en-US');
	});
});
