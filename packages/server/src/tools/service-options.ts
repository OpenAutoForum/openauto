import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/server';
import type { Service } from '@openautoforum/brand-pack';
import type { GetServiceOptionsByMileageOutput } from '@openautoforum/standards/scheduling/operations';
import {
	GetBookingOptionsInputSchema,
	GetBookingOptionsOutputSchema,
	GetServiceOptionsBaseOutputSchema,
	GetServiceOptionsByMileageOutputSchema,
	GetServiceOptionsInputSchema,
	GetServiceOptionsOutputSchema,
} from '@openautoforum/standards/scheduling/operations';
import {
	canonicalizeSelections,
	getDealerOptions,
	getOwnedVehicle,
	getTenantDealer,
} from '../data/scheduling-policy.js';
import { backendMessage } from '../lib/backend-i18n.js';
import { createMCPErrorResponse, ERROR_CODES } from '../lib/errors.js';
import { getMarketConfig } from '../lib/locale-config.js';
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

const logger = createLogger('service-options-tools');

const MAINTENANCE_INTERVAL_MILES = 5000;

const SERVICES_AT_MILEAGE_INTERVAL: Record<number, string[]> = {
	5000: ['SVC-001', 'SVC-002'],
	10000: ['SVC-001', 'SVC-002', 'SVC-004', 'SVC-007'],
	15000: ['SVC-001', 'SVC-002', 'SVC-003', 'SVC-004', 'SVC-007'],
	20000: ['SVC-001', 'SVC-002'],
	25000: ['SVC-001', 'SVC-002', 'SVC-004'],
	30000: ['SVC-001', 'SVC-002', 'SVC-003', 'SVC-004', 'SVC-005', 'SVC-006', 'SVC-007', 'SVC-008'],
};

const FULL_CYCLE_MILES = 30000;

function getServicesByMileage(
	mileage: number,
	services: Service[],
	mileageUnit: 'mi' | 'km' = 'mi',
): GetServiceOptionsByMileageOutput {
	if (mileageUnit === 'km') {
		const below = Math.floor(mileage / 10000) * 10000;
		return {
			vehicleMaintenanceInterval: {
				intervalMileage: Math.round(10000 / 1.609344),
				intervalKilometers: 10000,
				intervalMonths: 6,
			},
			servicesAtClosestIntervals: [below, below + 10000]
				.filter((km) => km > 0)
				.map((km) => ({
					intervalMileage: km / 1.609344,
					intervalKilometers: km,
					serviceOperations: services.filter((service) => service.maintenance),
				})),
		};
	}
	const intervalBelowMileage = Math.floor(mileage / MAINTENANCE_INTERVAL_MILES) * MAINTENANCE_INTERVAL_MILES;
	const intervalAboveMileage = intervalBelowMileage + MAINTENANCE_INTERVAL_MILES;

	const intervalsToShow = [intervalBelowMileage, intervalAboveMileage].filter((interval) => interval > 0);

	const servicesAtClosestIntervals = intervalsToShow.map((intervalMileage) => {
		const positionInCycle = intervalMileage % FULL_CYCLE_MILES || FULL_CYCLE_MILES;
		const opCodeIDs = SERVICES_AT_MILEAGE_INTERVAL[positionInCycle] ?? ['SVC-001', 'SVC-002'];
		const serviceOperations: typeof services = [];
		for (const service of services) {
			if (opCodeIDs.includes(service.opCodeID)) {
				serviceOperations.push(service);
			}
		}
		return { intervalMileage, serviceOperations };
	});

	return {
		vehicleMaintenanceInterval: {
			intervalMileage: MAINTENANCE_INTERVAL_MILES,
			intervalMonths: 6,
		},
		servicesAtClosestIntervals,
	};
}

export function registerServiceOptionsTools(server: McpServer): void {
	registerAppTool(
		server,
		'get_service_operations',
		{
			title: schedulingToolText('get_service_operations', 'title'),
			description: schedulingToolText('get_service_operations', 'description'),
			inputSchema: {
				...GetServiceOptionsInputSchema.shape,
				mileageUnit: GetServiceOptionsInputSchema.shape.mileageUnit.unwrap().unwrap().optional(),
			},
			outputSchema: GetServiceOptionsOutputSchema.shape,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...oauth2Meta(['scheduling'])._meta,
				...buildToolWidgetMeta('service-list'),
				'openai/toolInvocation/invoking': schedulingToolText('get_service_operations', 'invoking'),
				'openai/toolInvocation/invoked': schedulingToolText('get_service_operations', 'invoked'),
			},
		},
		// includePackages accepted for API shape completeness; demo data has no distinct bundle objects
		async (
			{ conversationLocale, dealerId, vin, mileage, mileageUnit, includePackages: _includePackages },
			requestCtx,
		) => {
			const extra = withConversationLocale(requestCtx, conversationLocale);
			const userId = getUserId(extra);
			if (!userId || !hasScope(extra, 'scheduling')) {
				return schedulingAuthChallenge(resolveRequestLocale(extra));
			}

			try {
				if (!(await getTenantDealer(dealerId)) || !(await getOwnedVehicle(userId, vin))) {
					return createMCPErrorResponse(
						ERROR_CODES.NOT_FOUND,
						schedulingMessage('contextMissing', resolveRequestLocale(extra)),
					);
				}
				const locale = resolveRequestLocale(extra);
				const unit = mileageUnit ?? getMarketConfig(locale).odometerUnit;
				const { services } = await getDealerOptions(dealerId, locale, vin);
				if (mileage !== undefined) {
					const mileageData = getServicesByMileage(mileage, services, unit);
					const intervalCount = mileageData.servicesAtClosestIntervals.length;

					logger.debug({ userId, dealerId, vin, mileage, intervalCount }, 'get_service_operations (mileage) completed');

					const contentText = schedulingMessage('intervalsLoaded', locale, {
						count: intervalCount,
						mileage: mileage.toLocaleString(locale),
						unit,
					});
					const structuredContent = GetServiceOptionsByMileageOutputSchema.parse({
						conversationLocale,
						...mileageData,
						SYSTEM_CONSTRAINT: {
							onlyOfferFor: [schedulingInstruction('scheduling a service appointment', locale)],
							wizardDrivesFlow: true,
						},
					});
					return {
						structuredContent,
						content: [{ type: 'text' as const, text: contentText }],
					};
				}

				const count = services.length;

				logger.debug({ userId, dealerId, vin, count }, 'get_service_operations completed');

				const contentText = schedulingMessage('servicesLoaded', locale, {
					count,
				});
				const structuredContent = GetServiceOptionsBaseOutputSchema.parse({
					conversationLocale,
					serviceOperations: services,
					SYSTEM_CONSTRAINT: {
						onlyOfferFor: [schedulingInstruction('scheduling a service appointment', locale)],
						wizardDrivesFlow: true,
					},
				});
				return {
					structuredContent,
					content: [{ type: 'text' as const, text: contentText }],
				};
			} catch (error) {
				const errorMessage = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ userId, dealerId, vin, mileage, error: errorMessage }, 'get_service_operations failed');
				return createMCPErrorResponse(
					ERROR_CODES.FETCH_FAILED,
					backendMessage('common.error', resolveRequestLocale(extra)),
					{ dealerId, vin },
				);
			}
		},
	);

	registerAppTool(
		server,
		'get_booking_options',
		{
			title: schedulingToolText('get_booking_options', 'title'),
			description: schedulingToolText('get_booking_options', 'description'),
			inputSchema: GetBookingOptionsInputSchema.shape,
			outputSchema: GetBookingOptionsOutputSchema.shape,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
			_meta: {
				...oauth2Meta(['scheduling'])._meta,
				ui: { visibility: ['app'] as const },
				'openai/toolInvocation/invoking': schedulingToolText('get_booking_options', 'invoking'),
				'openai/toolInvocation/invoked': schedulingToolText('get_booking_options', 'invoked'),
			},
		},
		async ({ dealerId, vin, opCodeIDs }, extra) => {
			const userId = getUserId(extra);
			if (!userId || !hasScope(extra, 'scheduling')) {
				return schedulingAuthChallenge(resolveRequestLocale(extra));
			}

			try {
				if (
					!(await requireProvider('customers').findById(userId)) ||
					!(await getTenantDealer(dealerId)) ||
					(vin && !(await getOwnedVehicle(userId, vin)))
				) {
					return createMCPErrorResponse(
						ERROR_CODES.NOT_FOUND,
						schedulingMessage('contextMissing', resolveRequestLocale(extra)),
					);
				}
				const locale = resolveRequestLocale(extra);
				await canonicalizeSelections(
					dealerId,
					{ serviceOperations: opCodeIDs.map((opCodeID) => ({ opCodeID })) },
					locale,
					vin,
				);
				const { advisors, transportationOptions } = await getDealerOptions(dealerId, locale, vin);
				logger.debug({ userId, dealerId, vin }, 'get_booking_options completed');

				const contentText = schedulingMessage('optionsLoaded', locale, {
					advisors: advisors.length,
					transports: transportationOptions.length,
				});
				const structuredContent = GetBookingOptionsOutputSchema.parse({
					advisors,
					transportationOptions,
				});
				return {
					structuredContent,
					content: [{ type: 'text' as const, text: contentText }],
				};
			} catch (error) {
				const errorMessage = error instanceof Error ? error.message : 'Unknown error';
				logger.error({ userId, dealerId, error: errorMessage }, 'get_booking_options failed');
				return createMCPErrorResponse(
					ERROR_CODES.FETCH_FAILED,
					backendMessage('common.invalidInput', resolveRequestLocale(extra)),
					{ dealerId },
				);
			}
		},
	);
}
