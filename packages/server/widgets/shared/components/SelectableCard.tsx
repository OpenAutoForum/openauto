/**
 * SelectableCard Component
 *
 * Reusable card button with selection state styling.
 * Used across wizard steps for vehicle, dealer, service, and transport selection.
 */

import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import messages from '../i18n/shared-scheduler-messages';

interface SelectableCardProps {
	/** Unique key for the card */
	id: string;
	/** Whether this card is currently selected */
	isSelected: boolean;
	/** Click handler */
	onSelect: () => void;
	/** Whether interactions are disabled */
	isDisabled?: boolean;
	/** Optional highlight styling (e.g., for "preferred" dealer) */
	isHighlighted?: boolean;
	/** Card content */
	children: ReactNode;
	/** Additional class names */
	className?: string;
}

export function SelectableCard({
	id,
	isSelected,
	onSelect,
	isDisabled = false,
	isHighlighted = false,
	children,
	className = '',
}: SelectableCardProps) {
	return (
		<button
			key={id}
			type="button"
			onClick={onSelect}
			disabled={isDisabled}
			aria-pressed={isSelected}
			className={`
				w-full text-left p-4 rounded-xl border transition-all
				${
					isSelected
						? 'border-info-strong bg-info-selected'
						: isHighlighted
							? 'border-accent bg-accent-soft hover:border-accent-strong'
							: 'border-default bg-surface hover:border-strong'
				}
				${isDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
				${className}
			`}
		>
			{children}
		</button>
	);
}

/**
 * SelectedCheckmark Component
 *
 * Checkmark indicator shown on selected cards.
 */
export function SelectedCheckmark() {
	const intl = useIntl();
	return (
		<div className="w-5 h-5 rounded-full bg-info flex items-center justify-center shrink-0">
			<svg className="w-3 h-3 text-inverse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
				<title>
					{intl.formatMessage({
						id: 'scheduler.selected',
						defaultMessage: messages['en-US']['scheduler.selected'],
					})}
				</title>
				<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
			</svg>
		</div>
	);
}
