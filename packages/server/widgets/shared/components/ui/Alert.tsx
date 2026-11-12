import { cva, type VariantProps } from 'class-variance-authority';
import { CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../utils/cn.js';

const alertVariants = cva('flex items-center gap-3 w-full p-4 rounded-[var(--radius-xl,12px)] text-sm leading-5', {
	variants: {
		color: {
			primary: '',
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
		},
	},
	compoundVariants: [
		{ color: 'primary', variant: 'solid', class: 'alert-primary-solid' },
		{ color: 'primary', variant: 'soft', class: 'alert-primary-soft' },
		{ color: 'primary', variant: 'outline', class: 'alert-primary-outline' },
		{ color: 'danger', variant: 'solid', class: 'alert-danger-solid' },
		{ color: 'danger', variant: 'soft', class: 'alert-danger-soft' },
		{ color: 'danger', variant: 'outline', class: 'alert-danger-outline' },
		{ color: 'success', variant: 'solid', class: 'alert-success-solid' },
		{ color: 'success', variant: 'soft', class: 'alert-success-soft' },
		{ color: 'success', variant: 'outline', class: 'alert-success-outline' },
		{ color: 'info', variant: 'solid', class: 'alert-info-solid' },
		{ color: 'info', variant: 'soft', class: 'alert-info-soft' },
		{ color: 'info', variant: 'outline', class: 'alert-info-outline' },
		{
			color: 'discovery',
			variant: 'solid',
			class: 'alert-discovery-solid',
		},
		{ color: 'discovery', variant: 'soft', class: 'alert-discovery-soft' },
		{
			color: 'discovery',
			variant: 'outline',
			class: 'alert-discovery-outline',
		},
		{ color: 'caution', variant: 'solid', class: 'alert-caution-solid' },
		{ color: 'caution', variant: 'soft', class: 'alert-caution-soft' },
		{ color: 'caution', variant: 'outline', class: 'alert-caution-outline' },
		{ color: 'warning', variant: 'solid', class: 'alert-warning-solid' },
		{ color: 'warning', variant: 'soft', class: 'alert-warning-soft' },
		{ color: 'warning', variant: 'outline', class: 'alert-warning-outline' },
	],
	defaultVariants: {
		color: 'primary',
		variant: 'outline',
	},
});

type AlertColor = NonNullable<VariantProps<typeof alertVariants>['color']>;

function getDefaultIndicator(color: AlertColor): ReactNode {
	const iconProps = {
		className: 'size-5 shrink-0',
		'aria-hidden': true as const,
	};
	if (color === 'warning' || color === 'caution' || color === 'danger') {
		return <TriangleAlert {...iconProps} />;
	}
	if (color === 'success') return <CircleCheck {...iconProps} />;
	return <Info {...iconProps} />;
}

interface AlertProps
	extends Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'color'>,
		VariantProps<typeof alertVariants> {
	title?: ReactNode;
	description?: ReactNode;
	actions?: ReactNode;
	indicator?: ReactNode | false;
}

export const Alert = forwardRef<HTMLDivElement, AlertProps>(function Alert(
	{ color = 'primary', variant = 'outline', title, description, actions, indicator, className, ...rest },
	ref,
) {
	const showIndicator = indicator !== false;
	const indicatorContent = indicator ?? getDefaultIndicator(color ?? 'primary');
	const role = color === 'danger' || color === 'warning' || color === 'caution' ? 'alert' : 'status';

	return (
		<div ref={ref} className={cn(alertVariants({ color, variant }), className)} role={role} {...rest}>
			{showIndicator ? <div className="shrink-0">{indicatorContent}</div> : null}
			<div className="flex flex-1 items-center justify-between min-w-0">
				<div>
					{title ? <div className="font-semibold text-pretty">{title}</div> : null}
					{description ? <div className={cn('text-pretty', title && 'mt-0.5')}>{description}</div> : null}
				</div>
				{actions ? <div className="flex gap-2 ml-4 shrink-0">{actions}</div> : null}
			</div>
		</div>
	);
});
