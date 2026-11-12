import { randomUUID } from 'node:crypto';
import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Dealer as PackDealer, VehicleWithEngine } from '@openauto/brand-pack';
import type { CustomerVehicle } from '@openauto/standards/customer';
import type { Dealer } from '@openauto/standards/dealer';
import {
	CancelAppointmentInputSchema,
	CancelAppointmentOutputSchema,
	StartCancellationInputSchema,
	type StartCancellationOutput,
	StartCancellationOutputSchema,
} from '@openauto/standards/scheduling/operations';
import { getDealerTimezone, getTenantDealer } from '../data/scheduling-policy.js';
import { isFutureAppointment } from '../data/time-slot-generator.js';
import { backendMessage } from '../lib/backend-i18n.js';
import { createMCPErrorResponse, ERROR_CODES } from '../lib/errors.js';
import { createLogger } from '../lib/logger.js';
import { getUserId, hasScope, resolveRequestLocale, withConversationLocale } from '../lib/request-context.js';
import {
	schedulingAuthChallenge,
	schedulingInstruction,
	schedulingMessage,
	schedulingToolText,
} from '../lib/scheduling-localization.js';
import { oauth2Meta } from '../lib/security-schemes.js';
import { getSchedulingStore, requireProvider } from '../pack/active-pack.js';
import { buildToolWidgetMeta } from '../widgets/meta.js';

const logger = createLogger('cancellation-tools');
const SCHEDULING_SCOPE = 'scheduling';

function toCustomerVehicle(vehicle: VehicleWithEngine): CustomerVehicle {
	return {
		vehicleKey: vehicle.vin,
		vin: vehicle.vin,
		make: vehicle.make,
		model: vehicle.model,
		modelYear: String(vehicle.year),
		...(vehicle.trim && { trim: vehicle.trim }),
		...(vehicle.color && { color: vehicle.color }),
		isPrimary: vehicle.primary ?? false,
		...(vehicle.odometer !== undefined && {
			odometer: { value: vehicle.odometer, uom: vehicle.odometerUnit ?? 'mi' },
		}),
	};
}

function toDealer(dealer: PackDealer): Dealer {
	const { street, city, state, zipCode, country } = dealer.address;
	return {
		dealerId: dealer.id,
		dealerName: dealer.name,
		website: dealer.website,
		address: `${street}, ${city}, ${state} ${zipCode}, ${country}`,
		street,
		city,
		state,
		country,
		zip: zipCode,
		contactDetails: dealer.phone,
		addressTitle: dealer.name,
		position: dealer.location,
	};
}

export function registerCancellationTools(server: McpServer): void {
	const { _meta: authMeta } = oauth2Meta(['scheduling']);
	const cancellationWidgetMeta = buildToolWidgetMeta('cancellation-wizard');

	registerAppTool(
		server,
		'start_cancellation',
		{
			title: schedulingToolText('start_cancellation', 'title'),
			description: schedulingToolText('start_cancellation', 'description'),
			inputSchema: StartCancellationInputSchema.shape,
			outputSchema: StartCancellationOutputSchema.shape,
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				openWorldHint: false,
			},
			_meta: {
				...authMeta,
				ui: {
					...cancellationWidgetMeta.ui,
					visibility: ['model', 'app'],
				},
				'openai/toolInvocation/invoking': schedulingToolText('start_cancellation', 'invoking'),
				'openai/toolInvocation/invoked': schedulingToolText('start_cancellation', 'invoked'),
			},
		},
		async (args, extra) => {
			const ctx = withConversationLocale(extra as Record<string, unknown>, args.conversationLocale);
			const userId = getUserId(ctx);
			if (!userId || !hasScope(ctx, SCHEDULING_SCOPE)) {
				logger.warn({ hasUserId: Boolean(userId), requiredScope: SCHEDULING_SCOPE }, 'start_cancellation auth denied');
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

				const vehicles = (await customers.vehiclesByCustomerId(customer.id)).map(toCustomerVehicle);

				if (vehicles.length === 0) {
					return {
						structuredContent: StartCancellationOutputSchema.parse({
							conversationLocale: args.conversationLocale,
							SYSTEM_CONSTRAINT: { noVehiclesFound: true },
						}),
						content: [
							{
								type: 'text' as const,
								text: schedulingMessage('noVehicles', resolveRequestLocale(ctx)),
							},
						],
					};
				}

				const dealers = (await requireProvider('dealers').serviceDealers()).map(toDealer);
				const output: StartCancellationOutput = {
					conversationLocale: args.conversationLocale,
					SYSTEM_CONSTRAINT: {
						wizardDrivesFlow: true,
						cancellationIsPermanent: true,
						doNotAsk: (
							[
								'which dealer should I use',
								'which appointment should I cancel',
								'are you sure you want to cancel',
							] as const
						).map((key) => schedulingInstruction(key, resolveRequestLocale(ctx))),
						onlyRespondTo: (
							[
								'help questions from the cancellation wizard',
								'explicit requests to stop the cancellation flow',
							] as const
						).map((key) => schedulingInstruction(key, resolveRequestLocale(ctx))),
					},
				};

				logger.info(
					{
						userId,
						vehicleCount: vehicles.length,
						dealerCount: dealers.length,
					},
					'start_cancellation completed',
				);

				return {
					content: [
						{
							type: 'text' as const,
							text: schedulingMessage('cancellationReady', resolveRequestLocale(ctx)),
						},
					],
					structuredContent: StartCancellationOutputSchema.parse(output),
					_meta: {
						viewUUID: randomUUID(),
						customer: {
							customerKey: customer.id,
							name: {
								firstName: customer.firstName,
								lastName: customer.lastName,
							},
							preferredDealerId: customer.preferredDealerId,
						},
						vehicles,
						dealers,
					},
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ userId, error: errorMsg }, 'start_cancellation failed');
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
		'cancel_appointment',
		{
			title: schedulingToolText('cancel_appointment', 'title'),
			description: schedulingToolText('cancel_appointment', 'description'),
			inputSchema: CancelAppointmentInputSchema.shape,
			outputSchema: CancelAppointmentOutputSchema.shape,
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				openWorldHint: false,
			},
			_meta: {
				...authMeta,
				ui: { visibility: ['app'] },
				'openai/toolInvocation/invoking': schedulingToolText('cancel_appointment', 'invoking'),
				'openai/toolInvocation/invoked': schedulingToolText('cancel_appointment', 'invoked'),
			},
		},
		async ({ appointmentId, dealerId }, extra) => {
			const ctx = extra as Record<string, unknown>;
			const userId = getUserId(ctx);
			if (!userId || !hasScope(ctx, SCHEDULING_SCOPE)) {
				logger.warn(
					{
						hasUserId: Boolean(userId),
						requiredScope: SCHEDULING_SCOPE,
						appointmentId,
						dealerId,
					},
					'cancel_appointment auth denied',
				);
				return schedulingAuthChallenge(resolveRequestLocale(ctx));
			}

			try {
				const store = getSchedulingStore();
				const customers = requireProvider('customers');
				const customer = await customers.findById(userId);
				const appointment = await store.getById(appointmentId);
				const vehicle = appointment ? await customers.vehicleByVin(appointment.vin) : undefined;
				const dealerKnown = Boolean(await getTenantDealer(dealerId));
				const dealerTimezone = dealerKnown ? await getDealerTimezone(dealerId) : undefined;

				const denialReason = !appointment
					? 'appointment_not_found'
					: appointment.dealerId !== dealerId || !dealerKnown
						? 'dealer_mismatch'
						: !isFutureAppointment(
									appointment.appointmentDate,
									appointment.appointmentTime,
									appointment.appointmentTimezone ?? (dealerTimezone as string),
								)
							? 'not_upcoming'
							: !vehicle
								? 'vehicle_not_found'
								: !customer || vehicle.customerId !== customer.id
									? 'owner_mismatch'
									: null;

				if (denialReason) {
					logger.warn({ userId, appointmentId, dealerId, reason: denialReason }, 'cancel_appointment denied');
					return createMCPErrorResponse(
						ERROR_CODES.NOT_FOUND,
						schedulingMessage('appointmentMissing', resolveRequestLocale(ctx)),
						{ appointmentId, dealerId },
					);
				}

				const cancelled = await store.cancel(appointmentId);
				if (!cancelled) {
					logger.warn({ userId, appointmentId, dealerId }, 'cancel_appointment store update failed');
					return createMCPErrorResponse(
						ERROR_CODES.CANCELLATION_FAILED,
						schedulingMessage('cancelFailed', resolveRequestLocale(ctx)),
						{ appointmentId, dealerId },
					);
				}

				const output = CancelAppointmentOutputSchema.parse({
					success: true,
					SYSTEM_CONSTRAINT: {
						appointmentCancelled: true,
						cancellationIsPermanent: true,
						onlyOfferFor: [
							schedulingInstruction(
								'booking a new appointment if the user wants to reschedule',
								resolveRequestLocale(ctx),
							),
						],
					},
				});

				logger.info({ userId, appointmentId, dealerId }, 'cancel_appointment completed');

				return {
					content: [
						{
							type: 'text' as const,
							text: schedulingMessage('cancelled', resolveRequestLocale(ctx), {
								id: appointmentId,
							}),
						},
					],
					structuredContent: output,
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ userId, appointmentId, dealerId, error: errorMsg }, 'cancel_appointment failed');
				return createMCPErrorResponse(
					ERROR_CODES.CANCELLATION_FAILED,
					backendMessage('common.error', resolveRequestLocale(ctx)),
					{ appointmentId, dealerId },
				);
			}
		},
	);
}
