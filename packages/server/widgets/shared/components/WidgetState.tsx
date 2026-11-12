import { useIntl } from 'react-intl';
import { EmptyMessage, LoadingIndicator } from './ui/index.js';
import { WidgetShell } from './WidgetShell.js';

interface WidgetLoadingStateProps {
	description?: string;
}

export function WidgetLoadingState({ description }: WidgetLoadingStateProps) {
	const intl = useIntl();
	const displayDescription =
		description ??
		intl.formatMessage({
			id: 'widgetState.loadingDescription',
			defaultMessage: 'This should only take a moment.',
		});

	return (
		<WidgetShell className="p-4">
			<div className="flex min-h-30 items-center justify-center gap-2 text-primary">
				<LoadingIndicator size="20" />
				{displayDescription}
			</div>
		</WidgetShell>
	);
}

interface WidgetEmptyStateProps extends WidgetLoadingStateProps {
	title: string;
}

export function WidgetEmptyState({ title, description }: WidgetEmptyStateProps) {
	const intl = useIntl();
	const displayDescription =
		description ??
		intl.formatMessage({
			id: 'widgetState.emptyDescription',
			defaultMessage: 'Try again or ask for a different view.',
		});

	return (
		<WidgetShell>
			<EmptyMessage fill="none" className="min-h-30 p-4">
				<EmptyMessage.Title>{title}</EmptyMessage.Title>
				<EmptyMessage.Description>{displayDescription}</EmptyMessage.Description>
			</EmptyMessage>
		</WidgetShell>
	);
}
