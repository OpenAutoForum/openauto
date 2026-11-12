import { randomUUID } from 'node:crypto';
import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
	StartUpdateWizardInputSchema,
	StartUpdateWizardOutputSchema,
	UpdateAppointmentInputSchema,
	UpdateAppointmentOutputSchema,
} from '@openauto/standards/scheduling/operations';
import {
	canonicalizeSelections,
	getDealerTimezone,
	getTenantDealer,
	validateAppointmentSlot,
} from '../data/scheduling-policy.js';
import { isFutureAppointment } from '../data/time-slot-generator.js';
import { backendMessage } from '../lib/backend-i18n.js';
import { createMCPErrorResponse, ERROR_CODES } from '../lib/errors.js';
import { createLogger } from '../lib/logger.js';
import { getUserId, hasScope, resolveRequestLocale, withConversationLocale } from '../lib/request-context.js';
import {
	localizeAppointment,
	schedulingAuthChallenge,
	schedulingInstruction,
	schedulingMessage,
	schedulingToolText,
} from '../lib/scheduling-localization.js';
import { oauth2Meta } from '../lib/security-schemes.js';
import { getSchedulingStore, requireProvider } from '../pack/active-pack.js';
import { buildToolWidgetMeta } from '../widgets/meta.js';

const logger = createLogger('update-wizard-tools');
const SCHEDULING_SCOPE = 'scheduling';

export function registerUpdateWizardTools(server: McpServer): void {
	const { _meta: authMeta } = oauth2Meta(['scheduling']);
	const widgetMeta = buildToolWidgetMeta('update-wizard');

	registerAppTool(
		server,
		'start_update',
		{
			title: schedulingToolText('start_update', 'title'),
			description: schedulingToolText('start_update', 'description'),
			inputSchema: StartUpdateWizardInputSchema.shape,
			outputSchema: StartUpdateWizardOutputSchema.shape,
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...authMeta,
				...widgetMeta,
				ui: {
					...widgetMeta.ui,
					visibility: ['model', 'app'] as const,
				},
				'openai/toolInvocation/invoking': schedulingToolText('start_update', 'invoking'),
				'openai/toolInvocation/invoked': schedulingToolText('start_update', 'invoked'),
			},
		},
		async (args, extra) => {
			const ctx = withConversationLocale(extra as Record<string, unknown>, args.conversationLocale);
			const userId = getUserId(ctx);
			if (!userId || !hasScope(ctx, SCHEDULING_SCOPE)) {
				logger.warn({ hasUserId: Boolean(userId), requiredScope: SCHEDULING_SCOPE }, 'start_update auth denied');
				return schedulingAuthChallenge(resolveRequestLocale(ctx));
			}

			try {
				const customers = requireProvider('customers');
				const customer = await customers.findById(userId);

				if (!customer) {
					return createMCPErrorResponse(
						ERROR_CODES.NOT_FOUND,
						schedulingMessage('accountMissing', resolveRequestLocale(ctx)),
						{ userId },
					);
				}

				const vehicles = await customers.vehiclesByCustomerId(customer.id);

				if (vehicles.length === 0) {
					return {
						structuredContent: StartUpdateWizardOutputSchema.parse({
							conversationLocale: args.conversationLocale,
							SYSTEM_CONSTRAINT: { noVehiclesFound: true },
						}),
						content: [
							{
								type: 'text',
								text: schedulingMessage('noVehicles', resolveRequestLocale(ctx)),
							},
						],
					};
				}

				const dealers = await requireProvider('dealers').serviceDealers();

				logger.info(
					{
						userId,
						customerId: customer.id,
						vehicleCount: vehicles.length,
						dealerCount: dealers.length,
					},
					'start_update bootstrap complete',
				);

				const output = StartUpdateWizardOutputSchema.parse({
					conversationLocale: args.conversationLocale,
					SYSTEM_CONSTRAINT: {
						wizardDrivesFlow: true,
						editableFields: [
							'appointmentDate',
							'appointmentTime',
							'serviceOperations',
							'transport',
							'additionalComments',
						],
						notEditableFields: ['vehicle', 'dealer'],
						doNotAsk: (
							[
								'which appointment do you want to update',
								'what date or time do you prefer',
								'which services do you want to change',
								'how will you get around during service',
							] as const
						).map((key) => schedulingInstruction(key, resolveRequestLocale(ctx))),
						onlyRespondTo: (
							[
								'help questions from the wizard',
								'explicit requests to cancel the update process',
								'general questions not related to making selections',
							] as const
						).map((key) => schedulingInstruction(key, resolveRequestLocale(ctx))),
					},
				});

				return {
					structuredContent: output,
					content: [
						{
							type: 'text' as const,
							text: schedulingMessage('updateReady', resolveRequestLocale(ctx)),
						},
					],
					_meta: {
						viewUUID: randomUUID(),
						customer,
						vehicles,
						dealers,
					},
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ userId, error: errorMsg }, 'start_update failed');
				return createMCPErrorResponse(
					ERROR_CODES.FETCH_FAILED,
					backendMessage('common.error', resolveRequestLocale(ctx)),
					{ userId },
				);
			}
		},
	);

	registerAppTool(
		server,
		'update_appointment',
		{
			title: schedulingToolText('update_appointment', 'title'),
			description: schedulingToolText('update_appointment', 'description'),
			inputSchema: UpdateAppointmentInputSchema.shape,
			outputSchema: UpdateAppointmentOutputSchema.shape,
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...authMeta,
				ui: { visibility: ['app'] as const },
				'openai/toolInvocation/invoking': schedulingToolText('update_appointment', 'invoking'),
				'openai/toolInvocation/invoked': schedulingToolText('update_appointment', 'invoked'),
			},
		},
		async ({ appointmentId, dealerId, updates }, extra) => {
			const ctx = extra as Record<string, unknown>;
			const userId = getUserId(ctx);
			if (!userId || !hasScope(ctx, SCHEDULING_SCOPE)) {
				logger.warn({ hasUserId: Boolean(userId), requiredScope: SCHEDULING_SCOPE }, 'update_appointment auth denied');
				return schedulingAuthChallenge(resolveRequestLocale(ctx));
			}

			try {
				const store = getSchedulingStore();
				const existing = await store.getById(appointmentId);

				// Reusable not-found response — same shape for missing and IDOR cases so
				// callers cannot infer whether the appointment exists for another user.
				const notFoundResponse = createMCPErrorResponse(
					ERROR_CODES.NOT_FOUND,
					schedulingMessage('appointmentInactive', resolveRequestLocale(ctx), {
						id: appointmentId,
					}),
					{ appointmentId },
				);

				if (!existing) {
					return notFoundResponse;
				}

				// Verify the appointment's VIN belongs to the authenticated user.
				// Return the same "not found" response so callers cannot infer that the
				// appointment exists for a different user (IDOR protection).
				const customers = requireProvider('customers');
				const customer = await customers.findById(userId);
				const customerVehicles = customer ? await customers.vehiclesByCustomerId(customer.id) : [];
				const ownsAppointment = customerVehicles.some((vehicle) => vehicle.vin === existing.vin);

				if (!ownsAppointment) {
					return notFoundResponse;
				}

				if (existing.dealerId !== dealerId || !(await getTenantDealer(dealerId))) {
					return notFoundResponse;
				}
				const timezone = existing.appointmentTimezone ?? (await getDealerTimezone(dealerId));
				if (!isFutureAppointment(existing.appointmentDate, existing.appointmentTime, timezone)) return notFoundResponse;
				await validateAppointmentSlot(
					dealerId,
					updates.appointmentDate ?? existing.appointmentDate,
					updates.appointmentTime ?? existing.appointmentTime,
					timezone,
				);
				const selections = await canonicalizeSelections(dealerId, updates, resolveRequestLocale(ctx), existing.vin);
				const updated = await store.update(appointmentId, {
					...updates,
					...selections,
				});

				if (!updated) {
					return notFoundResponse;
				}

				logger.info({ userId, appointmentId }, 'update_appointment completed');

				const output = UpdateAppointmentOutputSchema.parse({
					success: true,
					appointment: await localizeAppointment(updated, resolveRequestLocale(ctx)),
					SYSTEM_CONSTRAINT: {
						appointmentUpdated: true,
					},
				});
				return {
					structuredContent: output,
					content: [
						{
							type: 'text' as const,
							text: schedulingMessage('updated', resolveRequestLocale(ctx), {
								id: appointmentId,
							}),
						},
					],
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ userId, appointmentId, error: errorMsg }, 'update_appointment failed');
				return createMCPErrorResponse(
					ERROR_CODES.UPDATE_FAILED,
					backendMessage('common.invalidInput', resolveRequestLocale(ctx)),
					{ appointmentId },
				);
			}
		},
	);
}
