/**
 * TextLink Component
 *
 * Drop-in replacement for @openai/apps-sdk-ui TextLink.
 * Renders an anchor that inherits current color, with optional underline.
 * Uses MCP Apps standard CSS variables with light-dark() fallbacks for dark mode.
 *
 * @see Original: @openai/apps-sdk-ui/components/TextLink
 */

import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../utils/cn.js';

interface TextLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'children'> {
	children: ReactNode;
	/** Use primary link color (blue). Default: false */
	primary?: boolean;
	/** Show underline. Default: true unless primary */
	underline?: boolean;
}

export function TextLink({
	children,
	primary = false,
	underline,
	className,
	href,
	target,
	rel,
	...rest
}: TextLinkProps) {
	const showUnderline = underline ?? !primary;

	const isExternalWeb = href?.startsWith('http');
	const linkTarget = target ?? (isExternalWeb ? '_blank' : undefined);
	const linkRel = rel ?? (isExternalWeb ? 'noopener noreferrer' : undefined);

	return (
		<a
			href={href}
			target={linkTarget}
			rel={linkRel}
			className={cn(
				'inline-flex items-center gap-0.5',
				'rounded-[var(--radius-sm,6px)]',
				'cursor-pointer',
				'[overflow-wrap:anywhere]',
				primary ? 'text-info hover:opacity-80' : 'text-current hover:opacity-80',
				showUnderline && 'underline decoration-current/70 underline-offset-[0.1em]',
				'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-ring-primary,#3b82f6)]',
				className,
			)}
			{...rest}
		>
			{children}
		</a>
	);
}
