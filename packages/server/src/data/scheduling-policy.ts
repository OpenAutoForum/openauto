import type { Advisor as PackAdvisor, Dealer, Service, TransportOption } from '@openautoforum/brand-pack';
import type { Advisor, Operation, Transport } from '@openautoforum/standards/scheduling';
import { getPackConfig, requireProvider } from '../pack/active-pack.js';
import { generateTimeSlots, isFutureAppointment } from './time-slot-generator.js';

export async function getTenantDealer(dealerId: string): Promise<Dealer | undefined> {
	return (await requireProvider('dealers').serviceDealers()).find((dealer) => dealer.id === dealerId);
}

export async function getDealerTimezone(dealerId: string): Promise<string> {
	const dealer = await getTenantDealer(dealerId);
	if (!dealer) throw new Error('Dealer unavailable');
	if ('timezone' in dealer && typeof dealer.timezone === 'string') return dealer.timezone;
	if (dealer.address.country === 'BR') return 'America/Sao_Paulo';
	if (dealer.address.country === 'MX') return 'America/Mexico_City';
	const state = dealer.address.state;
	if (['CA', 'OR', 'WA', 'NV'].includes(state)) return 'America/Los_Angeles';
	if (['IL', 'TX'].includes(state)) return 'America/Chicago';
	if (['CO', 'UT'].includes(state)) return 'America/Denver';
	if (state === 'AZ') return 'America/Phoenix';
	return 'America/New_York';
}

export async function getOwnedVehicle(userId: string, vin: string) {
	const customers = requireProvider('customers');
	const customer = await customers.findById(userId);
	const vehicle = customer ? (await customers.vehiclesByCustomerId(customer.id)).find((v) => v.vin === vin) : undefined;
	return customer && vehicle ? { customer, vehicle } : undefined;
}

/** Optional provider-specific dealer membership; legacy catalog is shared within its brand tenant. */
async function atDealer<T>(options: T[], dealerId: string): Promise<T[]> {
	if (!(await getTenantDealer(dealerId))) return [];
	return options.filter((option) => {
		if (typeof option !== 'object' || option === null) return false;
		if ('dealerId' in option) return option.dealerId === dealerId;
		if ('dealerIds' in option && Array.isArray(option.dealerIds)) return option.dealerIds.includes(dealerId);
		return true;
	});
}

export async function getDealerOptions(
	dealerId: string,
	locale?: string,
	vin?: string,
): Promise<{
	services: Service[];
	advisors: PackAdvisor[];
	transportationOptions: TransportOption[];
}> {
	const resolvedLocale = locale ?? getPackConfig().defaultLocale;
	const service = requireProvider('service');
	const atDealerServices = await atDealer(await service.services(resolvedLocale), dealerId);
	const compatible = await Promise.all(
		atDealerServices.map((operation) => service.isServiceCompatible(operation.opCodeID, vin)),
	);
	return {
		services: atDealerServices.filter((_, index) => compatible[index]),
		advisors: await atDealer(await service.advisors(), dealerId),
		transportationOptions: (await atDealer(await service.transportOptions(resolvedLocale), dealerId)).filter(
			(option) => option.enabled !== false,
		),
	};
}

export async function canonicalizeSelections(
	dealerId: string,
	selection: {
		serviceOperations?: Operation[];
		transport?: Transport;
		advisor?: Advisor;
	},
	locale?: string,
	vin?: string,
) {
	const options = await getDealerOptions(dealerId, locale, vin);
	const serviceOperations = selection.serviceOperations?.map((operation) => {
		const canonical = options.services.find((service) => service.opCodeID === operation.opCodeID);
		if (!canonical) throw new Error('Invalid service selection');
		// Pack-internal flag: never persisted into appointments.
		const { requiresCombustionEngine: _internal, ...publicService } = canonical;
		return {
			...publicService,
			...(operation.customerComments !== undefined && {
				customerComments: operation.customerComments,
			}),
		};
	});
	if (
		serviceOperations &&
		(serviceOperations.length === 0 ||
			new Set(serviceOperations.map((s) => s.opCodeID)).size !== serviceOperations.length)
	) {
		throw new Error('Invalid service selection');
	}
	const transport =
		selection.transport && options.transportationOptions.find((option) => option.code === selection.transport?.code);
	const advisor =
		selection.advisor && options.advisors.find((option) => option.advisorId === selection.advisor?.advisorId);
	if (selection.transport && !transport) throw new Error('Invalid transport selection');
	if (selection.advisor && !advisor) throw new Error('Invalid advisor selection');
	return {
		...(serviceOperations && { serviceOperations }),
		...(transport && {
			transport: {
				code: transport.code,
				name: transport.name,
				...(selection.transport?.comments !== undefined && {
					comments: selection.transport.comments,
				}),
			},
		}),
		...(advisor && { advisor }),
	};
}

export async function validateAppointmentSlot(dealerId: string, date: string, time: string, timezone?: string) {
	const resolvedTimezone = timezone ?? (await getDealerTimezone(dealerId));
	const dealer = await getTenantDealer(dealerId);
	if (!dealer || !isFutureAppointment(date, time, resolvedTimezone)) throw new Error('Invalid appointment slot');
	const slots = generateTimeSlots(dealerId, date, date, new Date(), {
		timezone: resolvedTimezone,
		serviceHours: dealer.serviceHours,
	});
	if (!slots.availableTimeslots.days[0]?.timeslots?.some((slot) => slot.time === time && slot.isOpen)) {
		throw new Error('Invalid appointment slot');
	}
}
