import { FormattedMessage, useIntl } from 'react-intl';
import { Alert, Button } from '../../shared/components/ui';

// Never render transport/provider error text: it may contain private implementation details.
export function BookingError({ step, onRetry }: { step: string; onRetry?: () => void }) {
	const intl = useIntl();
	return (
		<div className="py-8" role="alert">
			<Alert
				color="danger"
				variant="soft"
				title={intl.formatMessage({ id: `booking.${step}.error.title` })}
				description={intl.formatMessage({ id: `booking.${step}.error.body` })}
				actions={
					onRetry && (
						<Button size="sm" color="danger" variant="soft" onClick={onRetry}>
							<FormattedMessage id="booking.retry" />
						</Button>
					)
				}
			/>
		</div>
	);
}
