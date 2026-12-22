import type { SchedulingStore } from '@openautoforum/brand-pack';
import type { Appointment, AppointmentUpdates } from '@openautoforum/standards/scheduling';
import type { BookAppointmentInput } from '@openautoforum/standards/scheduling/operations';

/** Default scheduling store used when a pack does not supply its own. State is per instance. */
export function createInMemorySchedulingStore(): SchedulingStore {
	const store = new Map<string, Appointment>();

	return {
		async create(booking: BookAppointmentInput, appointmentTimezone?: string) {
			const appointmentId = `APT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
			const confirmationNumber = `CONF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

			const appointment: Appointment = {
				appointmentId,
				confirmationNumber,
				status: 'SCHEDULED',
				dealerId: booking.dealerId,
				appointmentDate: booking.appointmentDate,
				appointmentTime: booking.appointmentTime,
				appointmentTimezone,
				vin: booking.vehicle.vin,
				serviceOperations: booking.serviceOperations,
				transport: booking.transport,
				advisor: booking.advisor,
				additionalComments: booking.additionalComments,
				customer: {
					identifier: booking.customer.identifier,
					name: booking.customer.name,
					contactMethod: booking.customer.contactMethods,
				},
			};

			store.set(appointmentId, appointment);
			return appointment;
		},

		/**
		 * Note: Cancelled appointments are intentionally filtered out and treated as
		 * unavailable. This means `undefined` is returned when the appointment id does
		 * not exist and when the appointment exists but has status `CANCELLED`.
		 */
		async getById(id: string) {
			const appointment = store.get(id);
			if (!appointment || appointment.status === 'CANCELLED') return undefined;
			return appointment;
		},

		async listByVin(vin: string, dealerId: string, startDate?: string, endDate?: string) {
			return Array.from(store.values()).filter((a) => {
				if (a.vin !== vin || a.dealerId !== dealerId || a.status === 'CANCELLED') return false;
				if (startDate && a.appointmentDate < startDate) return false;
				if (endDate && a.appointmentDate > endDate) return false;
				return true;
			});
		},

		async listByDealerId(dealerId: string) {
			return Array.from(store.values()).filter((a) => a.dealerId === dealerId && a.status !== 'CANCELLED');
		},

		async update(id: string, updates: AppointmentUpdates) {
			const existing = store.get(id);
			if (!existing || existing.status === 'CANCELLED') return undefined;

			const updated: Appointment = {
				...existing,
				...updates,
				// Re-pin immutable fields so no caller can override them
				appointmentId: existing.appointmentId,
				vin: existing.vin,
				dealerId: existing.dealerId,
				appointmentTimezone: existing.appointmentTimezone,
				customer: existing.customer,
				status: existing.status,
				confirmationNumber: existing.confirmationNumber,
			};
			store.set(id, updated);
			return updated;
		},

		async cancel(id: string) {
			const existing = store.get(id);
			if (!existing) return undefined;

			const cancelled: Appointment = { ...existing, status: 'CANCELLED' };
			store.set(id, cancelled);
			return cancelled;
		},
	};
}
