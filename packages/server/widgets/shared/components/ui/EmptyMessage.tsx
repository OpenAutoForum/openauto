/**
 * EmptyMessage Component
 *
 * Drop-in replacement for @openai/apps-sdk-ui EmptyMessage.
 * Compound component with Title and Description sub-components.
 *
 * @see Original: @openai/apps-sdk-ui/components/EmptyMessage
 */

import type { ReactNode } from 'react';

/* ============================================
   Fill modes
   ============================================ */

type EmptyMessageFill = 'static' | 'absolute' | 'none';

const fillStyles: Record<EmptyMessageFill, string> = {
	static: 'w-full h-full',
	absolute: 'absolute inset-0',
	none: '',
};

/* ============================================
   Main component
   ============================================ */

interface EmptyMessageProps {
	children: ReactNode;
	className?: string;
	fill?: EmptyMessageFill;
}

function EmptyMessageRoot({ children, className, fill = 'static' }: EmptyMessageProps) {
	return (
		<div
			className={['flex flex-col items-center justify-center', fillStyles[fill], className ?? '']
				.filter(Boolean)
				.join(' ')}
		>
			{children}
		</div>
	);
}

/* ============================================
   Sub-components
   ============================================ */

interface TitleProps {
	children: ReactNode;
	className?: string;
}

function Title({ children, className }: TitleProps) {
	return (
		<div
			className={['max-w-[90%] text-default text-base font-semibold text-center text-balance', className ?? '']
				.filter(Boolean)
				.join(' ')}
		>
			{children}
		</div>
	);
}

interface DescriptionProps {
	children: ReactNode;
	className?: string;
}

function Description({ children, className }: DescriptionProps) {
	return (
		<div
			className={['max-w-[90%] mt-1.5 text-secondary text-sm leading-[1.45] text-center text-balance', className ?? '']
				.filter(Boolean)
				.join(' ')}
		>
			{children}
		</div>
	);
}

/* ============================================
   Compose as compound component
   ============================================ */

export const EmptyMessage = Object.assign(EmptyMessageRoot, {
	Title,
	Description,
});
