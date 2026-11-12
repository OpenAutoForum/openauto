import { normalizeLocale } from '../../../src/lib/locale-shared.js';
import { useMCPAppContext } from './use-mcp-app.js';

export function useDisplayMode(): 'inline' | 'fullscreen' | 'pip' {
	const mcp = useMCPAppContext();
	return mcp?.hostContext?.displayMode ?? 'inline';
}
export function normalizeWidgetLocale(locale?: string): string {
	const language = locale?.trim().replace(/_/g, '-').toLowerCase().split('-')[0];
	return language === 'pt' ? 'pt-BR' : language === 'es' ? 'es-MX' : 'en-US';
}
export function resolveWidgetLocale(
	forced?: string,
	host?: string,
	defaultLocale?: string,
	conversationLocale?: unknown,
): string {
	return normalizeLocale(conversationLocale) ?? normalizeWidgetLocale(forced || host || defaultLocale || 'en-US');
}
export function useLocale(): string {
	const mcp = useMCPAppContext();
	const config =
		typeof window === 'undefined'
			? undefined
			: (
					window as unknown as {
						__OPEN_AUTO_CONFIG__?: { locale?: string; defaultLocale?: string };
					}
				).__OPEN_AUTO_CONFIG__;
	return resolveWidgetLocale(
		config?.locale,
		mcp?.hostContext?.locale,
		config?.defaultLocale,
		normalizeLocale(mcp?.toolInput?.conversationLocale) ??
			normalizeLocale(mcp?.toolResult?.structuredContent?.conversationLocale),
	);
}
