import { useContext } from 'react';
import { IntlContext } from 'react-intl';

/**
 * Localized "Loading..." for the accessible name of loading indicators. UI primitives can render outside an
 * IntlProvider (isolated tests), so this falls back to English instead of throwing like useIntl().
 */
export function useLoadingLabel(): string {
	const intl = useContext(IntlContext);
	return intl ? intl.formatMessage({ id: 'common.loading' }) : 'Loading...';
}
