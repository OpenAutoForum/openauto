import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type HTMLAttributes } from 'react';
import { cn } from '../../utils/cn.js';

const badgeVariants = cva('inline-flex items-center gap-1 font-semibold whitespace-nowrap', {
	variants: {
		color: {
			accent: '',
			success: '',
			warning: '',
			info: '',
			secondary: '',
			discovery: '',
			danger: '',
			vehicle: '',
		},
		variant: {
			soft: '',
			solid: '',
			outline: '',
		},
		size: {
			sm: 'h-5 px-[5px] text-xs rounded-[var(--radius-xs,4px)]',
			md: 'h-[22px] px-1.5 text-sm rounded-[var(--radius-xs,4px)]',
			lg: 'h-6 px-2 text-sm rounded-[var(--radius-sm,6px)]',
		},
	},
	compoundVariants: [
		{ color: 'accent', variant: 'solid', class: 'badge-accent-solid' },
		{ color: 'accent', variant: 'soft', class: 'badge-accent-soft' },
		{ color: 'accent', variant: 'outline', class: 'badge-accent-outline' },
		{ color: 'success', variant: 'solid', class: 'badge-success-solid' },
		{ color: 'success', variant: 'soft', class: 'badge-success-soft' },
		{ color: 'success', variant: 'outline', class: 'badge-success-outline' },
		{ color: 'warning', variant: 'solid', class: 'badge-warning-solid' },
		{ color: 'warning', variant: 'soft', class: 'badge-warning-soft' },
		{ color: 'warning', variant: 'outline', class: 'badge-warning-outline' },
		{ color: 'info', variant: 'solid', class: 'badge-info-solid' },
		{ color: 'info', variant: 'soft', class: 'badge-info-soft' },
		{ color: 'info', variant: 'outline', class: 'badge-info-outline' },
		{ color: 'secondary', variant: 'solid', class: 'badge-secondary-solid' },
		{ color: 'secondary', variant: 'soft', class: 'badge-secondary-soft' },
		{
			color: 'secondary',
			variant: 'outline',
			class: 'badge-secondary-outline',
		},
		{
			color: 'discovery',
			variant: 'solid',
			class: 'badge-discovery-solid',
		},
		{ color: 'discovery', variant: 'soft', class: 'badge-discovery-soft' },
		{
			color: 'discovery',
			variant: 'outline',
			class: 'badge-discovery-outline',
		},
		{ color: 'danger', variant: 'solid', class: 'badge-danger-solid' },
		{ color: 'danger', variant: 'soft', class: 'badge-danger-soft' },
		{ color: 'danger', variant: 'outline', class: 'badge-danger-outline' },
		{ color: 'vehicle', variant: 'solid', class: 'badge-vehicle-solid' },
		{ color: 'vehicle', variant: 'soft', class: 'badge-vehicle-soft' },
		{ color: 'vehicle', variant: 'outline', class: 'badge-vehicle-outline' },
	],
	defaultVariants: {
		color: 'secondary',
		variant: 'soft',
		size: 'sm',
	},
});

interface BadgeProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'color'>, VariantProps<typeof badgeVariants> {
	pill?: boolean;
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(function Badge(
	{ children, className, color, variant, size = 'sm', pill = false, ...rest },
	ref,
) {
	return (
		<span
			ref={ref}
			className={cn(badgeVariants({ color, variant, size }), pill && 'rounded-full', className)}
			{...rest}
		>
			{children}
		</span>
	);
});
