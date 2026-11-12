/**
 * Step State Components
 *
 * Reusable error and empty state displays for wizard steps.
 * Uses local UI components for consistent styling and theme support.
 */

import { useIntl } from 'react-intl';
import messages from '../i18n/shared-scheduler-messages';
import { Alert, Button, EmptyMessage } from './ui';

interface ErrorStateProps {
	/** Title text */
	title: string;
	/** Error message */
	message: string;
	/** Retry handler (optional) */
	onRetry?: () => void;
}

export function ErrorState({ title, message, onRetry }: ErrorStateProps) {
	const intl = useIntl();
	return (
		<div className="py-8">
			<Alert
				color="danger"
				variant="soft"
				title={title}
				description={message}
				actions={
					onRetry && (
						<Button size="sm" color="danger" variant="soft" onClick={onRetry}>
							{intl.formatMessage({
								id: 'scheduler.retry',
								defaultMessage: messages['en-US']['scheduler.retry'],
							})}
						</Button>
					)
				}
			/>
		</div>
	);
}

interface EmptyStateProps {
	/** Emoji icon */
	icon: string;
	/** Title text */
	title: string;
	/** Description text */
	message: string;
}

export function EmptyState({ icon, title, message }: EmptyStateProps) {
	return (
		<EmptyMessage fill="none" className="min-h-30 py-8">
			<div className="text-4xl mb-2">{icon}</div>
			<EmptyMessage.Title>{title}</EmptyMessage.Title>
			<EmptyMessage.Description>{message}</EmptyMessage.Description>
		</EmptyMessage>
	);
}
