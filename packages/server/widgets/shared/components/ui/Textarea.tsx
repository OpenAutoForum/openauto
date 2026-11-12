/**
 * Textarea Component
 *
 * Drop-in replacement for @openai/apps-sdk-ui Textarea.
 * Uses MCP Apps standard CSS variables with light-dark() fallbacks for dark mode.
 *
 * @see Original: @openai/apps-sdk-ui/components/Textarea
 */

import type { TextareaHTMLAttributes } from 'react';
import { cn } from '../../utils/cn.js';

interface TextareaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'disabled'> {
	disabled?: boolean;
	invalid?: boolean;
}

export function Textarea({ className, disabled = false, invalid = false, rows = 3, ...rest }: TextareaProps) {
	return (
		<div
			className={cn(
				'relative w-full overflow-hidden',
				'rounded-[var(--radius-md,8px)]',
				'text-sm text-default',
				'shadow-[inset_0_0_0_1px_var(--color-border-primary,light-dark(#d4d4d8,#3d3d3d))]',
				!disabled &&
					!invalid &&
					'hover:shadow-[inset_0_0_0_1px_var(--color-border-tertiary,light-dark(#a1a1aa,#555555))]',
				!disabled &&
					!invalid &&
					'focus-within:shadow-[inset_0_0_0_1px_var(--color-text-secondary,light-dark(#71717a,#a1a1aa))]',
				invalid && 'shadow-[inset_0_0_0_1px_var(--color-border-danger,light-dark(#ef4444,#f87171))]',
				disabled && 'cursor-not-allowed opacity-50',
				'transition-shadow duration-[var(--transition-duration-basic,150ms)]',
				className,
			)}
		>
			<textarea
				rows={rows}
				disabled={disabled}
				aria-invalid={invalid || undefined}
				className={cn(
					'block w-full max-w-full resize-none',
					'border-0 bg-transparent',
					'px-3 py-[6px]',
					'text-inherit leading-5',
					'placeholder:text-tertiary',
					'focus:outline-none',
					disabled && 'cursor-not-allowed',
				)}
				{...rest}
			/>
		</div>
	);
}
