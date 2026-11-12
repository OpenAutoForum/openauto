import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Customer, VehicleWithEngine } from '@openauto/brand-pack';
import type { CustomerVehicle } from '@openauto/standards/customer';
import {
	type GetCustomerProfileOutput,
	GetCustomerProfileOutputSchema,
	GetVehicleInputSchema,
	type GetVehicleOutput,
	GetVehicleOutputSchema,
	ListCustomerVehiclesInputSchema,
	ListCustomerVehiclesOutputSchema,
} from '@openauto/standards/customer/operations';
import { z } from 'zod';
import { backendMessage } from '../lib/backend-i18n.js';
import { createMCPErrorResponse, ERROR_CODES } from '../lib/errors.js';
import { resolveLocale } from '../lib/locale-config.js';
import { createLogger } from '../lib/logger.js';
import { getUserId, hasScope, resolveRequestLocale, withConversationLocale } from '../lib/request-context.js';
import {
	schedulingAuthChallenge,
	schedulingInstruction,
	schedulingMessage,
	schedulingToolText,
} from '../lib/scheduling-localization.js';
import { oauth2Meta } from '../lib/security-schemes.js';
import { requireProvider } from '../pack/active-pack.js';
import { buildToolWidgetMeta } from '../widgets/meta.js';

const logger = createLogger('customer-vehicle-tools');

function toCustomerProfile(customer: Customer): GetCustomerProfileOutput {
	const contactMethods: GetCustomerProfileOutput['contactMethods'] = [{ type: 'email', value: customer.email }];
	if (customer.phone) {
		contactMethods.push({ type: 'phone', value: customer.phone });
	}

	return {
		customerKey: customer.id,
		name: { firstName: customer.firstName, lastName: customer.lastName },
		contactMethods,
		...(customer.address && {
			address: {
				address: [customer.address.street],
				city: customer.address.city,
				state: customer.address.state,
				country: customer.address.country,
				postalCode: customer.address.zipCode,
			},
		}),
		...(customer.preferredDealerId && {
			preferredDealerId: customer.preferredDealerId,
		}),
	};
}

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

function toGetVehicleResponse(vehicle: VehicleWithEngine): GetVehicleOutput {
	return {
		vehicleKey: vehicle.vin,
		vin: vehicle.vin,
		make: vehicle.make,
		model: vehicle.model,
		modelYear: String(vehicle.year),
		...(vehicle.trim && { trim: vehicle.trim }),
		...(vehicle.color && { color: vehicle.color }),
		...(vehicle.odometer !== undefined && {
			odometer: { value: vehicle.odometer, uom: vehicle.odometerUnit ?? 'mi' },
		}),
	};
}

/**
 * `ownedVehicles`: register the owned-vehicle tools. `scheduler`: the profile points at scheduling follow-ups; without
 * it the profile copy and its offers stay on shopping (inventory and dealers).
 */
export function registerCustomerVehicleTools(
	server: McpServer,
	{ ownedVehicles, scheduler }: { ownedVehicles: boolean; scheduler: boolean },
): void {
	const profileOffers = scheduler
		? (['scheduling appointments', 'explaining services'] as const)
		: (['browsing inventory', 'finding dealers'] as const);
	server.registerTool(
		'get_customer_profile',
		{
			title: schedulingToolText('get_customer_profile', 'title'),
			description: scheduler
				? schedulingToolText('get_customer_profile', 'description')
				: backendMessage('customer.profileDescription', resolveLocale()),
			inputSchema: z.object({}),
			outputSchema: GetCustomerProfileOutputSchema.shape,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...oauth2Meta(['profile'])._meta,
				'openai/toolInvocation/invoking': schedulingToolText('get_customer_profile', 'invoking'),
				'openai/toolInvocation/invoked': schedulingToolText('get_customer_profile', 'invoked'),
			},
		},
		async (_args, extra) => {
			const userId = getUserId(extra);
			if (!userId || !hasScope(extra, 'profile')) {
				return schedulingAuthChallenge(resolveRequestLocale(extra));
			}

			try {
				const customers = requireProvider('customers');
				const customer = await customers.findById(userId);

				if (!customer) {
					return createMCPErrorResponse(
						ERROR_CODES.NOT_FOUND,
						schedulingMessage('accountMissing', resolveRequestLocale(extra)),
					);
				}

				logger.debug({ userId, customerKey: customer.id }, 'get_customer_profile completed');

				const profile = toCustomerProfile(customer);
				const contentText = schedulingMessage('profileLoaded', resolveRequestLocale(extra), {
					name: `${customer.firstName} ${customer.lastName}`,
				});
				const structuredContent = GetCustomerProfileOutputSchema.parse({
					...profile,
					SYSTEM_CONSTRAINT: {
						onlyOfferFor: profileOffers.map((key) => schedulingInstruction(key, resolveRequestLocale(extra))),
					},
				});
				return {
					structuredContent,
					content: [{ type: 'text' as const, text: contentText }],
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ userId, error: errorMsg }, 'get_customer_profile failed');
				return createMCPErrorResponse(
					ERROR_CODES.FETCH_FAILED,
					backendMessage('common.error', resolveRequestLocale(extra)),
					{ userId },
				);
			}
		},
	);

	if (!ownedVehicles) return;

	registerAppTool(
		server,
		'get_customer_vehicles',
		{
			title: schedulingToolText('get_customer_vehicles', 'title'),
			description: schedulingToolText('get_customer_vehicles', 'description'),
			inputSchema: ListCustomerVehiclesInputSchema.shape,
			outputSchema: ListCustomerVehiclesOutputSchema.shape,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...oauth2Meta(['vehicles'])._meta,
				...buildToolWidgetMeta('vehicle-list'),
				'openai/toolInvocation/invoking': schedulingToolText('get_customer_vehicles', 'invoking'),
				'openai/toolInvocation/invoked': schedulingToolText('get_customer_vehicles', 'invoked'),
			},
		},
		async ({ conversationLocale }, extra) => {
			extra = withConversationLocale(extra, conversationLocale) as typeof extra;
			const userId = getUserId(extra);
			if (!userId || !hasScope(extra, 'vehicles')) {
				return schedulingAuthChallenge(resolveRequestLocale(extra));
			}

			try {
				const customers = requireProvider('customers');
				const customer = await customers.findById(userId);

				if (!customer) {
					return createMCPErrorResponse(
						ERROR_CODES.NOT_FOUND,
						schedulingMessage('accountMissing', resolveRequestLocale(extra)),
					);
				}

				const rawVehicles = await customers.vehiclesByCustomerId(customer.id);
				const vehicles = rawVehicles.map(toCustomerVehicle);
				const count = vehicles.length;

				logger.debug({ userId, count }, 'get_customer_vehicles completed');

				const contentText = schedulingMessage('vehiclesLoaded', resolveRequestLocale(extra), { count });
				const structuredContent = ListCustomerVehiclesOutputSchema.parse({
					conversationLocale,
					vehicles,
					count,
					SYSTEM_CONSTRAINT: {
						onlyOfferFor: (['scheduling service appointments', 'viewing vehicle information'] as const).map((key) =>
							schedulingInstruction(key, resolveRequestLocale(extra)),
						),
						doNotOffer: (['adding vehicles', 'removing vehicles', 'modifying vehicle fields'] as const).map((key) =>
							schedulingInstruction(key, resolveRequestLocale(extra)),
						),
					},
				});
				return {
					structuredContent,
					content: [{ type: 'text' as const, text: contentText }],
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ userId, error: errorMsg }, 'get_customer_vehicles failed');
				return createMCPErrorResponse(
					ERROR_CODES.FETCH_FAILED,
					backendMessage('common.error', resolveRequestLocale(extra)),
					{ userId },
				);
			}
		},
	);

	server.registerTool(
		'get_vehicle_details',
		{
			title: schedulingToolText('get_vehicle_details', 'title'),
			description: schedulingToolText('get_vehicle_details', 'description'),
			inputSchema: GetVehicleInputSchema.shape,
			outputSchema: GetVehicleOutputSchema.shape,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...oauth2Meta(['vehicles'])._meta,
				'openai/toolInvocation/invoking': schedulingToolText('get_vehicle_details', 'invoking'),
				'openai/toolInvocation/invoked': schedulingToolText('get_vehicle_details', 'invoked'),
			},
		},
		async ({ vehicleKey }, extra) => {
			const userId = getUserId(extra);
			if (!userId || !hasScope(extra, 'vehicles')) {
				return schedulingAuthChallenge(resolveRequestLocale(extra));
			}

			try {
				const customers = requireProvider('customers');
				const customer = await customers.findById(userId);
				const rawVehicle = customer
					? (await customers.vehiclesByCustomerId(customer.id)).find((v) => v.vin === vehicleKey)
					: undefined;

				// Don't reveal whether a VIN exists to an unauthorized caller.
				if (!rawVehicle) {
					return createMCPErrorResponse(
						ERROR_CODES.NOT_FOUND,
						schedulingMessage('vehicleMissing', resolveRequestLocale(extra), {
							id: vehicleKey,
						}),
					);
				}

				logger.debug({ vehicleKey, userId }, 'get_vehicle_details completed');

				const vehicle = toGetVehicleResponse(rawVehicle);
				const contentText = schedulingMessage('vehicleLoaded', resolveRequestLocale(extra), {
					vehicle: `${vehicle.modelYear} ${vehicle.make} ${vehicle.model}`,
				});
				const structuredContent = GetVehicleOutputSchema.parse({
					...vehicle,
					SYSTEM_CONSTRAINT: {
						onlyOfferFor: (['scheduling service appointments', 'explaining services for this vehicle'] as const).map(
							(key) => schedulingInstruction(key, resolveRequestLocale(extra)),
						),
					},
				});
				return {
					structuredContent,
					content: [{ type: 'text' as const, text: contentText }],
				};
			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ vehicleKey, userId, error: errorMsg }, 'get_vehicle_details failed');
				return createMCPErrorResponse(
					ERROR_CODES.LOOKUP_FAILED,
					backendMessage('common.error', resolveRequestLocale(extra)),
					{ vehicleKeyHint: vehicleKey.slice(0, -6) },
				);
			}
		},
	);
}
