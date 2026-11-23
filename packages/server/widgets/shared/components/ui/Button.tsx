import { cva, type VariantProps } from 'class-variance-authority';
import { type ButtonHTMLAttributes, forwardRef } from 'react';
import { useLoadingLabel } from '../../i18n/use-loading-label.js';
import { cn } from '../../utils/cn.js';

const buttonVariants = cva(
	'relative inline-flex items-center justify-center font-medium leading-none whitespace-nowrap select-none transition-[background-color,color,filter] duration-[var(--transition-duration-basic,150ms)] ease-[var(--transition-ease-basic,ease)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ring-primary,#3b82f6)]',
	{
		variants: {
			color: {
				primary: '',
				secondary: '',
				danger: '',
				success: '',
				info: '',
				discovery: '',
				caution: '',
				warning: '',
			},
			variant: {
				solid: '',
				soft: '',
				outline: '',
				ghost: '',
			},
			size: {
				'3xs': 'h-[22px] px-1.5 text-xs gap-[3px] rounded-[var(--radius-sm,6px)]',
				'2xs': 'h-6 px-2 text-xs gap-1 rounded-[var(--radius-sm,6px)]',
				xs: 'h-[26px] px-2 text-sm gap-1 rounded-[var(--radius-sm,6px)]',
				sm: 'h-7 px-2.5 text-sm gap-1 rounded-[var(--radius-sm,6px)]',
				md: 'h-8 px-3 text-sm gap-1.5 rounded-[var(--radius-md,8px)]',
				lg: 'h-9 px-3 text-sm gap-1.5 rounded-[var(--radius-md,8px)]',
				xl: 'h-10 px-3.5 text-sm gap-1.5 rounded-[var(--radius-lg,10px)]',
				'2xl': 'h-11 px-3.5 text-base gap-1.5 rounded-[var(--radius-xl,12px)]',
				'3xl': 'h-12 px-4 text-base gap-1.5 rounded-[var(--radius-xl,12px)]',
			},
		},
		compoundVariants: [
			{ color: 'primary', variant: 'solid', class: 'btn-primary-solid' },
			{ color: 'primary', variant: 'soft', class: 'btn-primary-soft' },
			{ color: 'primary', variant: 'outline', class: 'btn-primary-outline' },
			{ color: 'primary', variant: 'ghost', class: 'btn-primary-ghost' },
			{ color: 'secondary', variant: 'solid', class: 'btn-secondary-solid' },
			{ color: 'secondary', variant: 'soft', class: 'btn-secondary-soft' },
			{
				color: 'secondary',
				variant: 'outline',
				class: 'btn-secondary-outline',
			},
			{ color: 'secondary', variant: 'ghost', class: 'btn-secondary-ghost' },
			{ color: 'danger', variant: 'solid', class: 'btn-danger-solid' },
			{ color: 'danger', variant: 'soft', class: 'btn-danger-soft' },
			{ color: 'danger', variant: 'outline', class: 'btn-danger-outline' },
			{ color: 'danger', variant: 'ghost', class: 'btn-primary-ghost' },
			{ color: 'success', variant: 'solid', class: 'btn-success-solid' },
			{ color: 'success', variant: 'soft', class: 'btn-success-soft' },
			{ color: 'success', variant: 'outline', class: 'btn-success-outline' },
			{ color: 'success', variant: 'ghost', class: 'btn-primary-ghost' },
			{ color: 'info', variant: 'solid', class: 'btn-info-solid' },
			{ color: 'info', variant: 'soft', class: 'btn-info-soft' },
			{ color: 'info', variant: 'outline', class: 'btn-info-outline' },
			{ color: 'info', variant: 'ghost', class: 'btn-primary-ghost' },
			{ color: 'discovery', variant: 'solid', class: 'btn-discovery-solid' },
			{ color: 'discovery', variant: 'soft', class: 'btn-discovery-soft' },
			{
				color: 'discovery',
				variant: 'outline',
				class: 'btn-discovery-outline',
			},
			{ color: 'discovery', variant: 'ghost', class: 'btn-primary-ghost' },
			{ color: 'caution', variant: 'solid', class: 'btn-caution-solid' },
			{ color: 'caution', variant: 'soft', class: 'btn-caution-soft' },
			{ color: 'caution', variant: 'outline', class: 'btn-caution-outline' },
			{ color: 'caution', variant: 'ghost', class: 'btn-primary-ghost' },
			{ color: 'warning', variant: 'solid', class: 'btn-warning-solid' },
			{ color: 'warning', variant: 'soft', class: 'btn-warning-soft' },
			{ color: 'warning', variant: 'outline', class: 'btn-warning-outline' },
			{ color: 'warning', variant: 'ghost', class: 'btn-primary-ghost' },
		],
		defaultVariants: {
			color: 'primary',
			variant: 'solid',
			size: 'md',
		},
	},
);

interface ButtonProps
	extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'color'>,
		VariantProps<typeof buttonVariants> {
	block?: boolean;
	uniform?: boolean;
	pill?: boolean;
	loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
	{
		children,
		color = 'primary',
		variant = 'solid',
		size = 'md',
		block = false,
		uniform = false,
		pill = true,
		loading = false,
		disabled,
		className,
		type = 'button',
		...rest
	},
	ref,
) {
	const isInert = disabled || loading;

	return (
		<button
			ref={ref}
			type={type}
			disabled={isInert}
			aria-disabled={isInert || undefined}
			className={cn(
				buttonVariants({ color, variant, size }),
				pill && 'rounded-full',
				block && 'w-full',
				uniform && 'px-0 aspect-square',
				isInert ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
				loading && '[&>span]:invisible',
				className,
			)}
			{...rest}
		>
			{loading ? (
				<span className="absolute inset-0 flex items-center justify-center">
					<LoadingSpinner />
				</span>
			) : null}
			<span className="inline-flex items-center justify-center gap-[inherit]">{children}</span>
		</button>
	);
});

function LoadingSpinner() {
	const label = useLoadingLabel();
	return (
		<output aria-label={label}>
			<span
				aria-hidden="true"
				className="inline-block size-[1em] animate-spin rounded-full border-2 border-current border-r-transparent"
			/>
		</output>
	);
}
