/**
 * Checkbox Component
 *
 * Drop-in replacement for @openai/apps-sdk-ui Checkbox.
 * Built on Radix UI Checkbox primitive for accessibility (keyboard nav, ARIA).
 * Uses MCP Apps standard CSS variables with light-dark() fallbacks for dark mode.
 *
 * @see Original: @openai/apps-sdk-ui/components/Checkbox (also Radix-based)
 */

import { Checkbox as RadixCheckbox } from 'radix-ui';
import { cn } from '../../utils/cn.js';

interface CheckboxProps {
	checked?: boolean;
	onCheckedChange?: (checked: boolean) => void;
	disabled?: boolean;
	className?: string;
	id?: string;
	name?: string;
}

export function Checkbox({ checked, onCheckedChange, disabled, className, id, name }: CheckboxProps) {
	return (
		<RadixCheckbox.Root
			id={id}
			name={name}
			checked={checked}
			onCheckedChange={(value) => onCheckedChange?.(value === true)}
			disabled={disabled}
			className={cn(
				'relative inline-flex items-center justify-center shrink-0',
				'size-[18px] rounded-[var(--radius-xs,4px)]',
				'border cursor-pointer',
				'transition-colors duration-[var(--transition-duration-basic,150ms)]',
				'border-[var(--color-border-primary,light-dark(#d4d4d8,#3d3d3d))] bg-transparent',
				'data-[state=checked]:border-[var(--color-background-inverse,light-dark(#18181b,#f0f0f0))] data-[state=checked]:bg-[var(--color-background-inverse,light-dark(#18181b,#f0f0f0))]',
				'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ring-primary,#3b82f6)]',
				'disabled:cursor-not-allowed disabled:opacity-50',
				className,
			)}
		>
			<RadixCheckbox.Indicator className="flex items-center justify-center">
				{/* Checkmark SVG matching the original 2px-arm CSS checkmark */}
				<svg
					className="size-3 text-inverse"
					viewBox="0 0 12 12"
					fill="none"
					stroke="currentColor"
					strokeWidth="2"
					strokeLinecap="round"
					strokeLinejoin="round"
				>
					<title>Checked</title>
					<path d="M2.5 6.5L5 9L9.5 3.5" />
				</svg>
			</RadixCheckbox.Indicator>
		</RadixCheckbox.Root>
	);
}
