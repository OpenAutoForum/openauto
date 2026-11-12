/**
 * StepHeader Component
 *
 * Consistent header for wizard steps with title and subtitle.
 * Optionally renders a trailing action element (e.g., help button).
 */

import type { ReactNode } from 'react';

interface StepHeaderProps {
	/** Step title */
	title: string;
	/** Step subtitle/description */
	subtitle: string;
	/** Optional trailing element (e.g., help button) */
	trailing?: ReactNode;
}

export function StepHeader({ title, subtitle, trailing }: StepHeaderProps) {
	return (
		<div className="flex justify-between items-center">
			<div>
				<h3 className="text-lg font-semibold">{title}</h3>
				<p className="text-sm text-secondary">{subtitle}</p>
			</div>
			{trailing}
		</div>
	);
}
