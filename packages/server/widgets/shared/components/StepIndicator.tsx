import { useIntl } from 'react-intl';

export interface StepConfig {
	id: string;
	label?: string;
	labelId?: string;
}

function CompletedIcon() {
	const intl = useIntl();
	const label = intl.formatMessage({
		id: 'scheduler.completed',
		defaultMessage: 'Completed',
	});
	return (
		<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-label={label}>
			<title>{label}</title>
			<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
		</svg>
	);
}

function getStepLabel(step: StepConfig): string {
	return step.label ?? step.labelId ?? step.id;
}

interface StepIndicatorProps<T extends string> {
	steps: readonly T[];
	stepConfig: Record<T, StepConfig>;
	currentStep: T;
	excludeSteps?: T[];
	completedSteps?: T[];
}

export function StepIndicator<T extends string>({
	steps,
	stepConfig,
	currentStep,
	excludeSteps = [],
	completedSteps = [],
}: StepIndicatorProps<T>) {
	const displaySteps = steps.filter((step) => !excludeSteps.includes(step)) as T[];
	const currentIndex = displaySteps.indexOf(currentStep);

	if (currentIndex === -1) return null;

	return (
		<div className="flex items-center justify-between mb-6">
			{displaySteps.map((stepId, index) => {
				const step = stepConfig[stepId];
				const isActive = stepId === currentStep;
				const isCompleted = completedSteps.includes(stepId) || index < currentIndex;
				const isPending = !isActive && !isCompleted;

				return (
					<div key={stepId} className="flex items-center flex-1">
						<div className="flex flex-col items-center">
							<div
								className={[
									'w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium',
									'transition-colors duration-200',
									isActive ? 'bg-info text-inverse' : '',
									isCompleted ? 'bg-success text-inverse' : '',
									isPending ? 'bg-surface-tertiary text-secondary' : '',
								]
									.filter(Boolean)
									.join(' ')}
							>
								{isCompleted ? <CompletedIcon /> : index + 1}
							</div>
							<span
								className={[
									'mt-1 text-xs font-medium',
									isActive ? 'text-info' : '',
									isCompleted ? 'text-success' : '',
									isPending ? 'text-secondary' : '',
								]
									.filter(Boolean)
									.join(' ')}
							>
								{getStepLabel(step)}
							</span>
						</div>
						{index < displaySteps.length - 1 && (
							<div
								className={['flex-1 h-0.5 mx-2', index < currentIndex ? 'bg-success' : 'bg-surface-tertiary'].join(' ')}
							/>
						)}
					</div>
				);
			})}
		</div>
	);
}

interface StepIndicatorCompactProps<T extends string> {
	steps: readonly T[];
	stepConfig: Record<T, StepConfig>;
	currentStep: T;
	excludeSteps?: T[];
}

export function StepIndicatorCompact<T extends string>({
	steps,
	stepConfig,
	currentStep,
	excludeSteps = [],
}: StepIndicatorCompactProps<T>) {
	const intl = useIntl();
	const displaySteps = steps.filter((step) => !excludeSteps.includes(step)) as T[];
	const currentIndex = displaySteps.indexOf(currentStep);

	if (currentIndex === -1) return null;

	const step = stepConfig[currentStep];

	return (
		<div className="flex items-center justify-between mb-4">
			<div className="flex items-center gap-2">
				<span className="text-xs text-secondary">
					{intl.formatMessage(
						{
							id: 'scheduler.stepProgress',
							defaultMessage: 'Step {current} of {total}',
						},
						{ current: currentIndex + 1, total: displaySteps.length },
					)}
				</span>
				<span className="text-sm font-medium">{getStepLabel(step)}</span>
			</div>
			<div className="flex-1 mx-4 h-1 bg-surface-tertiary rounded-full overflow-hidden">
				<div
					className="h-full bg-info transition-all duration-300"
					style={{
						width: `${((currentIndex + 1) / displaySteps.length) * 100}%`,
					}}
				/>
			</div>
		</div>
	);
}
