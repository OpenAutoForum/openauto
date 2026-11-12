import { IntlProvider } from 'react-intl';
import { normalizeWidgetLocale, useLocale } from '../hooks/use-display-mode.js';
import appointmentMessages from './appointment-messages.js';
import bookingMessages from './booking-messages.js';
import listMessages from './list-messages.js';
import enUS from './messages/en-US.js';
import esMX from './messages/es-MX.js';
import ptBR from './messages/pt-BR.js';
import schedulerMessages from './shared-scheduler-messages.js';

/**
 * Available message bundles keyed by locale.
 *
 * Message IDs are OEM-neutral so bundles can be reused across brands.
 */
export const messages: Record<string, Record<string, string>> = {
	'en-US': {
		...enUS,
		...bookingMessages['en-US'],
		...appointmentMessages['en-US'],
		...listMessages['en-US'],
		...schedulerMessages['en-US'],
	},
	'pt-BR': {
		...ptBR,
		...bookingMessages['pt-BR'],
		...appointmentMessages['pt-BR'],
		...listMessages['pt-BR'],
		...schedulerMessages['pt-BR'],
	},
	'es-MX': {
		...esMX,
		...bookingMessages['es-MX'],
		...appointmentMessages['es-MX'],
		...listMessages['es-MX'],
		...schedulerMessages['es-MX'],
	},
};

/**
 * Resolve the best matching locale from available messages.
 *
 * es* locales are treated as es-MX at the LocaleConfig level; this wrapper
 * mirrors that behavior by routing generic "es" to the es-MX bundle.
 */
function resolveLocale(locale: string): string {
	return normalizeWidgetLocale(locale);
}

export interface IntlWrapperProps {
	children: React.ReactNode;
}

/**
 * Wraps children with react-intl's IntlProvider using the MCP host locale.
 *
 * Usage:
 * ```tsx
 * export function InventoryWidget() {
 *   return (
 *     <IntlWrapper>
 *       <InventoryApp />
 *     </IntlWrapper>
 *   );
 * }
 * ```
 */
export function IntlWrapper({ children }: IntlWrapperProps) {
	const locale = useLocale();
	const resolvedLocale = resolveLocale(locale);
	const RawIntlProvider = IntlProvider as unknown as (props: {
		locale: string;
		messages: Record<string, string>;
		defaultLocale?: string;
		onError?: (err: unknown) => void;
		children?: unknown;
	}) => JSX.Element;

	return (
		<RawIntlProvider
			locale={resolvedLocale}
			messages={messages[resolvedLocale]}
			defaultLocale="en-US"
			onError={(err: unknown) => {
				// Suppress missing translation warnings in development
				const message = err instanceof Error ? err.message : String(err);
				const code = (err as { code?: string }).code;
				if (code === 'MISSING_TRANSLATION') {
					console.warn(`[i18n] Missing translation: ${message}`);
					return;
				}
				console.error('[i18n] Error:', message);
			}}
		>
			{children}
		</RawIntlProvider>
	);
}

export { resolveLocale };
