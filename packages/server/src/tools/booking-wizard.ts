import { randomUUID } from 'node:crypto';
import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
	BookAppointmentInputSchema,
	BookAppointmentOutputSchema,
	StartBookingInputSchema,
	StartBookingOutputSchema,
} from '@openauto/standards/scheduling/operations';
import {
	canonicalizeSelections,
	getDealerTimezone,
	getOwnedVehicle,
	getTenantDealer,
	validateAppointmentSlot,
} from '../data/scheduling-policy.js';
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

const logger = createLogger('booking-wizard-tools');

export function registerBookingWizardTools(server: McpServer): void {
	const { _meta: authMeta } = oauth2Meta(['scheduling']);

	// ── start_booking (launcher, model-visible) ───────────────────────────

	registerAppTool(
		server,
		'start_booking',
		{
			title: schedulingToolText('start_booking', 'title'),
			description: schedulingToolText('start_booking', 'description'),
			inputSchema: StartBookingInputSchema.shape,
			outputSchema: StartBookingOutputSchema.shape,
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...authMeta,
				...buildToolWidgetMeta('booking-wizard'),
				'openai/toolInvocation/invoking': schedulingToolText('start_booking', 'invoking'),
				'openai/toolInvocation/invoked': schedulingToolText('start_booking', 'invoked'),
			},
		},
		async (args, extra) => {
			const ctx = withConversationLocale(extra as Record<string, unknown>, args.conversationLocale);
			const userId = getUserId(ctx);
			if (!userId || !hasScope(ctx, 'scheduling')) return schedulingAuthChallenge(resolveRequestLocale(ctx));

			try {
				const customers = requireProvider('customers');
				const customer = await customers.findById(userId);

				if (!customer) {
					return createMCPErrorResponse(
						ERROR_CODES.NOT_FOUND,
						schedulingMessage('accountMissing', resolveRequestLocale(ctx)),
					);
				}

				const vehicles = await customers.vehiclesByCustomerId(customer.id);
				const context = args.vehicleContext;
				const normalize = (value: string) => value.trim().toLocaleLowerCase('en-US');
				// A make/year alone does not identify a vehicle. Never fall back to a
				// primary vehicle or loosen an invalid VIN into a model-only match.
				const matches =
					context && (context.vin || context.modelName)
						? vehicles.filter(
								(vehicle) =>
									(!context.vin || normalize(vehicle.vin) === normalize(context.vin)) &&
									(!context.make || normalize(vehicle.make) === normalize(context.make)) &&
									(!context.modelName || normalize(vehicle.model) === normalize(context.modelName)) &&
									(context.year === undefined || vehicle.year === context.year),
							)
						: [];
				const selectedVehicleVin = matches.length === 1 ? matches[0]?.vin : undefined;

				if (vehicles.length === 0) {
					return {
						structuredContent: StartBookingOutputSchema.parse({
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

				logger.info(
					{ userId, customerId: customer.id, vehicleCount: vehicles.length },
					'start_booking bootstrap complete',
				);

				// structuredContent: only data the MODEL needs — no PII
				const output = StartBookingOutputSchema.parse({
					conversationLocale: args.conversationLocale,
					SYSTEM_CONSTRAINT: {
						wizardDrivesFlow: true,
						doNotAsk: (
							[
								'which vehicle do you want to use',
								'which dealer would you prefer',
								'what services do you need',
								'what time works for you',
								'how will you get around during service',
							] as const
						).map((key) => schedulingInstruction(key, resolveRequestLocale(ctx))),
						onlyRespondTo: (
							[
								'help questions from the wizard Help panel (marked with [BOOKING WIZARD HELP REQUEST])',
								'explicit requests to cancel the booking process',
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
							text: schedulingMessage('bookingReady', resolveRequestLocale(ctx), { count: vehicles.length }),
						},
					],
					// _meta: data the WIDGET needs but hidden from the model (PII)
					// viewUUID scopes client-side state persistence per the MCP Apps pattern
					_meta: {
						viewUUID: randomUUID(),
						customer,
						vehicles,
						selectedVehicleVin,
						preferredDealerId: customer.preferredDealerId,
					},
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ userId, error: errorMsg }, 'start_booking failed');
				return createMCPErrorResponse(
					ERROR_CODES.FETCH_FAILED,
					backendMessage('common.error', resolveRequestLocale(ctx)),
					{ userId },
				);
			}
		},
	);

	// ── book_appointment (write, widget-only) ─────────────────────────────

	registerAppTool(
		server,
		'book_appointment',
		{
			title: schedulingToolText('book_appointment', 'title'),
			description: schedulingToolText('book_appointment', 'description'),
			inputSchema: BookAppointmentInputSchema.shape,
			outputSchema: BookAppointmentOutputSchema.shape,
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...oauth2Meta(['scheduling'])._meta,
				ui: { visibility: ['app'] as const },
				'openai/toolInvocation/invoking': schedulingToolText('book_appointment', 'invoking'),
				'openai/toolInvocation/invoked': schedulingToolText('book_appointment', 'invoked'),
			},
		},
		async (args, extra) => {
			const ctx = extra as Record<string, unknown>;
			const userId = getUserId(ctx);
			if (!userId || !hasScope(ctx, 'scheduling')) return schedulingAuthChallenge(resolveRequestLocale(ctx));

			try {
				const owned = await getOwnedVehicle(userId, args.vehicle.vin);
				if (!owned || !(await getTenantDealer(args.dealerId))) {
					return createMCPErrorResponse(
						ERROR_CODES.NOT_FOUND,
						schedulingMessage('bookingContextMissing', resolveRequestLocale(ctx)),
					);
				}
				const timezone = await getDealerTimezone(args.dealerId);
				await validateAppointmentSlot(args.dealerId, args.appointmentDate, args.appointmentTime, timezone);
				const selections = await canonicalizeSelections(
					args.dealerId,
					args,
					resolveRequestLocale(ctx),
					args.vehicle.vin,
				);
				const { customer, vehicle } = owned;
				const appointment = await getSchedulingStore().create(
					{
						...args,
						...selections,
						customer: {
							identifier: customer.id,
							name: {
								firstName: customer.firstName,
								lastName: customer.lastName,
							},
							contactMethods: [
								{ type: 'email', value: customer.email },
								...(customer.phone ? [{ type: 'phone' as const, value: customer.phone }] : []),
							],
						},
						vehicle: {
							vin: vehicle.vin,
							year: String(vehicle.year),
							make: vehicle.make,
							modelName: vehicle.model,
							...(vehicle.odometer !== undefined && {
								odometer: {
									value: vehicle.odometer,
									uom: vehicle.odometerUnit ?? 'mi',
								},
							}),
						},
					},
					timezone,
				);

				logger.info(
					{
						userId,
						appointmentId: appointment.appointmentId,
						dealerId: appointment.dealerId,
					},
					'book_appointment completed',
				);

				const output = BookAppointmentOutputSchema.parse({
					appointment,
					SYSTEM_CONSTRAINT: {
						appointmentCreated: true,
						onlyOfferFor: (
							[
								'answering questions about the booked appointment',
								'cancelling or rescheduling if the user asks',
							] as const
						).map((key) => schedulingInstruction(key, resolveRequestLocale(ctx))),
						doNotOffer: [
							schedulingInstruction('booking another appointment unless the user asks', resolveRequestLocale(ctx)),
						],
					},
				});
				return {
					structuredContent: output,
					content: [
						{
							type: 'text' as const,
							text: schedulingMessage('booked', resolveRequestLocale(ctx), {
								confirmation: appointment.confirmationNumber ?? '',
							}),
						},
					],
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ userId, error: errorMsg }, 'book_appointment failed');
				return createMCPErrorResponse(
					ERROR_CODES.BOOKING_FAILED,
					backendMessage('common.invalidInput', resolveRequestLocale(ctx)),
					{ userId },
				);
			}
		},
	);
}
