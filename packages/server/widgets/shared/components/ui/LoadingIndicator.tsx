/**
 * LoadingIndicator Component
 *
 * Drop-in replacement for @openai/apps-sdk-ui LoadingIndicator.
 * Pure CSS spinner matching the original's conic-gradient arc + dot animation.
 *
 * @see Original: @openai/apps-sdk-ui/components/Indicator
 */

import type { ComponentProps, CSSProperties } from 'react';

import { useLoadingLabel } from '../../i18n/use-loading-label.js';
import './loading-indicator.css';

/** Matches pure numeric strings like "20" or "3.5" (common SDK usage pattern) */
const NUMERIC_STRING_RE = /^\d+(\.\d+)?$/;

interface LoadingIndicatorProps extends Omit<ComponentProps<'div'>, 'children'> {
	/** Size in px (number) or CSS value (string). Default: "1em" */
	size?: number | string;
	/** Stroke width in px. Default: 2 */
	strokeWidth?: number;
}

export function LoadingIndicator({ className, size = '1em', strokeWidth = 2, style, ...rest }: LoadingIndicatorProps) {
	const label = useLoadingLabel();
	const sizeValue = typeof size === 'number' ? `${size}px` : NUMERIC_STRING_RE.test(size) ? `${size}px` : size;

	return (
		<output aria-label={label} className="contents">
			<div
				className={['loading-indicator', className ?? ''].filter(Boolean).join(' ')}
				aria-hidden="true"
				style={
					{
						'--indicator-size': sizeValue,
						'--indicator-stroke': `${strokeWidth}px`,
						...style,
					} as CSSProperties
				}
				{...rest}
			/>
		</output>
	);
}
