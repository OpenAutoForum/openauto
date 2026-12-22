import type { App } from '@modelcontextprotocol/ext-apps';
import type { Appointment } from '@openautoforum/standards/scheduling';
import { getMarket, isAppointmentFuture } from './formatters.js';

interface AppointmentDealer {
	id: string;
	name: string;
	timezone?: string;
}

/** Keep each provider read dealer-scoped while presenting one customer list. */
export async function loadCustomerAppointments(
	app: Pick<App, 'callServerTool'>,
	vins: string[],
	dealers: AppointmentDealer[],
): Promise<Appointment[]> {
	const requests = dealers.flatMap((dealer) => [...new Set(vins)].map((vin) => ({ dealer, vin })));
	const appointments = new Map<string, Appointment>();
	// Bound host concurrency even for brands with many dealerships.
	let nextRequest = 0;
	await Promise.all(
		Array.from({ length: Math.min(4, requests.length) }, async () => {
			while (nextRequest < requests.length) {
				const { dealer, vin } = requests[nextRequest++];
				const result = await app.callServerTool({
					name: 'get_appointments',
					arguments: { dealerId: dealer.id, vin },
				});
				const rows = (result.structuredContent as { appointments?: unknown } | undefined)?.appointments;
				if (result.isError || !Array.isArray(rows)) throw new Error('Invalid appointment response');
				for (const appointment of rows as Appointment[]) {
					const timezone = appointment.appointmentTimezone ?? dealer.timezone ?? getMarket().timezone;
					if (
						appointment.dealerId !== dealer.id ||
						appointment.vin !== vin ||
						appointment.status === 'CANCELLED' ||
						!isAppointmentFuture(appointment.appointmentDate, appointment.appointmentTime, timezone)
					)
						continue;
					appointments.set(appointment.appointmentId, {
						...appointment,
						dealerName: appointment.dealerName ?? dealer.name,
						appointmentTimezone: timezone,
					});
				}
			}
		}),
	);
	return [...appointments.values()].sort((a, b) =>
		`${a.appointmentDate}${a.appointmentTime}`.localeCompare(`${b.appointmentDate}${b.appointmentTime}`),
	);
}
