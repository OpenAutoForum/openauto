import { useEffect } from 'react';
import { applyBrandTokens } from '../utils/brand-tokens.js';
import { useTheme } from './use-theme.js';

/**
 * Calls applyBrandTokens on mount and whenever the host theme changes.
 *
 * MCPAppProvider already calls applyBrandTokens automatically on every host
 * context change, so most widgets do not need this hook directly. Use it only
 * in widgets that mount outside MCPAppProvider or that need explicit control
 * over when brand tokens are applied.
 */
export function useBrandTokens(): void {
	const theme = useTheme();

	useEffect(() => {
		applyBrandTokens(theme);
	}, [theme]);
}
