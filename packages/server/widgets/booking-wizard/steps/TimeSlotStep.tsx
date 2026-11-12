import { FormattedMessage, useIntl } from 'react-intl';
import { EmptyState, StepHeader } from '../../shared/components';
import { isAppointmentFuture } from '../../shared/utils/formatters.js';
import { BookingError } from '../components/BookingError.js';
import { HelpButton } from '../components/HelpPanel.js';
import type { TimeSlot } from '../types.js';
import { bookingTimezone, formatBookingDate, formatBookingTime } from '../utils.js';

interface TimeSlotStepProps {
	slots: TimeSlot[];
	selectedSlot: { date: string; time: string } | null;
	onSelect: (date: string, time: string) => void;
	onHelp: () => void;
	isLoading?: boolean;
	error?: string | null;
	onRetry?: () => void;
	timezone?: string;
}

export function TimeSlotStep({
	slots,
	selectedSlot,
	onSelect,
	onHelp,
	isLoading,
	error,
	onRetry,
	timezone = bookingTimezone(),
}: TimeSlotStepProps) {
	const intl = useIntl();
	const t = (id: string) => intl.formatMessage({ id });
	if (isLoading && !slots.length) return null;
	if (error) return <BookingError step="timeSlot" onRetry={onRetry} />;
	const available = slots.filter((slot) => slot.isAvailable && isAppointmentFuture(slot.date, slot.time, timezone));
	if (!available.length)
		return (
			<EmptyState icon="📅" title={t('booking.timeSlot.empty.title')} message={t('booking.timeSlot.empty.body')} />
		);
	const dates = [...new Set(available.map((slot) => slot.date))].sort();
	return (
		<div className="space-y-4">
			<StepHeader
				title={t('booking.timeSlot.title')}
				subtitle={intl.formatMessage({ id: 'booking.timeSlot.subtitle' }, { timezone })}
				trailing={<HelpButton onClick={onHelp} />}
			/>
			<div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4">
				{dates.map((date) => (
					<div key={date} className="shrink-0 w-56 p-4 rounded-xl border border-default bg-surface">
						<h4 className="font-semibold text-default mb-3">{formatBookingDate(date, intl.locale)}</h4>
						<div className="grid grid-cols-2 gap-2">
							{available
								.filter((slot) => slot.date === date)
								.sort((a, b) => a.time.localeCompare(b.time))
								.map((slot) => {
									const selected = selectedSlot?.date === slot.date && selectedSlot.time === slot.time;
									return (
										<button
											key={`${slot.date}-${slot.time}`}
											type="button"
											onClick={() => onSelect(slot.date, slot.time)}
											disabled={isLoading}
											aria-pressed={selected}
											aria-label={intl.formatMessage(
												{ id: 'booking.timeSlot.select' },
												{
													date: formatBookingDate(date, intl.locale),
													time: formatBookingTime(slot.time, intl.locale),
												},
											)}
											className={`px-3 py-2 rounded-lg text-sm font-medium transition-all ${selected ? 'bg-info text-inverse' : 'bg-surface-secondary text-secondary hover:bg-surface-tertiary'}`}
										>
											{formatBookingTime(slot.time, intl.locale)}
										</button>
									);
								})}
						</div>
					</div>
				))}
			</div>
			{selectedSlot && (
				<div className="p-3 rounded-lg bg-info-soft border border-info">
					<p className="text-sm text-info">
						<FormattedMessage
							id="booking.timeSlot.selected"
							values={{
								date: formatBookingDate(selectedSlot.date, intl.locale),
								time: formatBookingTime(selectedSlot.time, intl.locale),
							}}
						/>
					</p>
				</div>
			)}
		</div>
	);
}
