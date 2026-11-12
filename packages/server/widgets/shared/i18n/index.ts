/**
 * Internationalization (i18n) utilities for Open Auto MCP widgets.
 *
 * Widgets should wrap their trees with IntlWrapper and use react-intl's
 * hooks/components for copy. Message IDs are OEM-neutral so bundles can
 * be shared across brands.
 */

export { useLocale } from '../hooks/use-display-mode.js';
export { IntlWrapper, type IntlWrapperProps } from './IntlWrapper.js';
export { default as enUS } from './messages/en-US.js';
export { default as ptBR } from './messages/pt-BR.js';
export { default as esMX } from './messages/es-MX.js';
