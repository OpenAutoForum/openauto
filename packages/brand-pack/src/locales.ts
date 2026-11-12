/** UI languages the Open Auto server has messages and formatters for. Region subtags (pt-PT, es-ES) map onto these. */
export const SUPPORTED_LANGUAGES = ['en', 'es', 'pt'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

/** The primary language subtag of a BCP 47 tag, lower-cased (`pt_BR` and `PT-br` both give `pt`). */
export function localeLanguage(locale: string): string {
	return locale.trim().replaceAll('_', '-').toLowerCase().split('-')[0] ?? '';
}

export function isSupportedLocale(locale: unknown): locale is string {
	return typeof locale === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(localeLanguage(locale));
}

export function unsupportedLocaleMessage(locale: string): string {
	return `Unsupported locale "${locale}". Supported languages: ${SUPPORTED_LANGUAGES.join(', ')} (e.g. en-US, es-MX, pt-BR).`;
}
