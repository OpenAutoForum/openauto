import type { CSSProperties, ReactNode } from 'react';
import { useLocale } from '../hooks/use-display-mode.js';
import { readOpenAutoConfig, resolveLocalized } from '../utils/open-auto-config.js';

interface WidgetShellProps {
	children: ReactNode;
	className?: string;
	style?: CSSProperties;
}

/**
 * Wrapper component for widget layout.
 * All widgets should be wrapped in this component.
 *
 * Theme/styling is handled globally by MCPAppProvider via useHostStyles,
 * so WidgetShell no longer needs to set data-theme.
 */
export function WidgetShell({ children, className, style }: WidgetShellProps) {
	return (
		<div className={className} style={style}>
			{children}
			<PackNotice />
		</div>
	);
}

/** The active pack's `notices.widget`, in the conversation locale with pack-default fallback. */
export function PackNotice() {
	const locale = useLocale();
	const config = readOpenAutoConfig();
	const notice = resolveLocalized(
		config?.brand?.notices?.widget,
		locale,
		config?.brand?.defaultLocale ?? config?.defaultLocale,
	);
	return notice ? (
		<p className="mt-3 text-xs text-secondary" role="note">
			{notice}
		</p>
	) : null;
}
