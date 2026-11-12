import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
	GetAppointmentsInputSchema,
	GetAppointmentsOutputSchema,
	GetAvailableSlotsInputSchema,
	GetAvailableSlotsOutputSchema,
} from '@openauto/standards/scheduling/operations';
import {
	canonicalizeSelections,
	getDealerTimezone,
	getOwnedVehicle,
	getTenantDealer,
} from '../data/scheduling-policy.js';
import { generateTimeSlots } from '../data/time-slot-generator.js';
import { backendMessage } from '../lib/backend-i18n.js';
import { createMCPErrorResponse, ERROR_CODES } from '../lib/errors.js';
import { createLogger } from '../lib/logger.js';
import { getUserId, hasScope, resolveRequestLocale } from '../lib/request-context.js';
import {
	localizeAppointment,
	schedulingAuthChallenge,
	schedulingMessage,
	schedulingToolText,
} from '../lib/scheduling-localization.js';
import { oauth2Meta } from '../lib/security-schemes.js';
import { getSchedulingStore, requireProvider } from '../pack/active-pack.js';

const logger = createLogger('scheduling-tools');

export function registerSchedulingTools(server: McpServer): void {
	const { _meta: authMeta } = oauth2Meta(['scheduling']);

	registerAppTool(
		server,
		'get_available_time_slots',
		{
			title: schedulingToolText('get_available_time_slots', 'title'),
			description: schedulingToolText('get_available_time_slots', 'description'),
			inputSchema: GetAvailableSlotsInputSchema.shape,
			outputSchema: GetAvailableSlotsOutputSchema.shape,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...authMeta,
				'openai/toolInvocation/invoking': schedulingToolText('get_available_time_slots', 'invoking'),
				'openai/toolInvocation/invoked': schedulingToolText('get_available_time_slots', 'invoked'),
			},
		},
		async ({ dealerId, startDate, endDate, vin, opCodeIDs, advisorId, transportationId }, extra) => {
			const ctx = extra as Record<string, unknown>;
			const userId = getUserId(ctx);
			if (!userId || !hasScope(ctx, 'scheduling')) return schedulingAuthChallenge(resolveRequestLocale(ctx));

			try {
				const dealer = await getTenantDealer(dealerId);
				if (
					!(await requireProvider('customers').findById(userId)) ||
					!dealer ||
					(vin && !(await getOwnedVehicle(userId, vin)))
				) {
					return createMCPErrorResponse(
						ERROR_CODES.NOT_FOUND,
						schedulingMessage('contextMissing', resolveRequestLocale(ctx)),
					);
				}
				await canonicalizeSelections(
					dealerId,
					{
						...(opCodeIDs && {
							serviceOperations: opCodeIDs.map((opCodeID) => ({ opCodeID })),
						}),
						...(advisorId && { advisor: { advisorId } }),
						...(transportationId && { transport: { code: transportationId } }),
					},
					resolveRequestLocale(ctx),
					vin,
				);
				const result = generateTimeSlots(dealerId, startDate, endDate, new Date(), {
					timezone: await getDealerTimezone(dealerId),
					serviceHours: dealer.serviceHours,
				});
				const parsed = GetAvailableSlotsOutputSchema.parse({
					dealerId,
					availableTimeslots: result.availableTimeslots,
				});

				return {
					content: [
						{
							type: 'text',
							text: schedulingMessage('slotsLoaded', resolveRequestLocale(ctx)),
						},
					],
					structuredContent: parsed,
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ userId, dealerId, error: errorMsg }, 'get_available_time_slots failed');
				return createMCPErrorResponse(
					ERROR_CODES.FETCH_FAILED,
					backendMessage('common.invalidInput', resolveRequestLocale(ctx)),
					{ dealerId },
				);
			}
		},
	);

	registerAppTool(
		server,
		'get_appointments',
		{
			title: schedulingToolText('get_appointments', 'title'),
			description: schedulingToolText('get_appointments', 'description'),
			inputSchema: GetAppointmentsInputSchema.shape,
			outputSchema: GetAppointmentsOutputSchema.shape,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...authMeta,
				'openai/toolInvocation/invoking': schedulingToolText('get_appointments', 'invoking'),
				'openai/toolInvocation/invoked': schedulingToolText('get_appointments', 'invoked'),
			},
		},
		async ({ dealerId, appointmentId, vin, startDate, endDate }, extra) => {
			const ctx = extra as Record<string, unknown>;
			const userId = getUserId(ctx);
			if (!userId || !hasScope(ctx, 'scheduling')) return schedulingAuthChallenge(resolveRequestLocale(ctx));

			try {
				if (!appointmentId && !vin) {
					return createMCPErrorResponse(
						ERROR_CODES.VALIDATION_FAILED,
						schedulingMessage('provideId', resolveRequestLocale(ctx)),
						{ dealerId },
					);
				}

				const store = getSchedulingStore();
				const customers = requireProvider('customers');
				const raw = appointmentId ? await store.getById(appointmentId) : undefined;
				const customer = await customers.findById(userId);
				const ownedVins = new Set(
					customer ? (await customers.vehiclesByCustomerId(customer.id)).map((vehicle) => vehicle.vin) : [],
				);
				const tenantDealer = await getTenantDealer(dealerId);
				const byId =
					tenantDealer && raw?.dealerId === dealerId && ownedVins.has(raw.vin) && (!vin || vin === raw.vin)
						? raw
						: undefined;
				const appointments = appointmentId
					? byId
						? [byId]
						: []
					: tenantDealer && vin && ownedVins.has(vin)
						? await store.listByVin(vin, dealerId, startDate, endDate)
						: [];

				const count = appointments.length;
				const parsed = GetAppointmentsOutputSchema.parse({
					appointments: await Promise.all(
						appointments.map((appointment) => localizeAppointment(appointment, resolveRequestLocale(ctx))),
					),
				});

				return {
					content: [
						{
							type: 'text',
							text: schedulingMessage('appointmentsLoaded', resolveRequestLocale(ctx), { count }),
						},
					],
					structuredContent: parsed,
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ userId, appointmentId, vin, error: errorMsg }, 'get_appointments failed');
				return createMCPErrorResponse(
					ERROR_CODES.FETCH_FAILED,
					backendMessage('common.error', resolveRequestLocale(ctx)),
					{ appointmentId, vin },
				);
			}
		},
	);
}
