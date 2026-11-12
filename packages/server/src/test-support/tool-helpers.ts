import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import type { BrandPack } from '@openauto/brand-pack';

type ToolResult = Awaited<ReturnType<Client['callTool']>>;

export function text(result: ToolResult): string {
	return (result.content as { text: string }[])[0]?.text ?? '';
}

interface DayResult {
	timeslots: { time: string; isOpen: boolean }[];
}

/** First open (or, with `open: false`, first closed) slot on `date`, so tests never hard-code the hashed availability. */
export async function findSlot(
	client: Client,
	dealerId: string,
	date: string,
	open = true,
): Promise<string | undefined> {
	const result = await client.callTool({
		name: 'get_available_time_slots',
		arguments: { dealerId, startDate: date, endDate: date },
	});
	const days = (result.structuredContent as { availableTimeslots: { days: DayResult[] } }).availableTimeslots.days;
	return days[0]?.timeslots.find((slot) => slot.isOpen === open)?.time;
}

/** A pack whose customers own no vehicles, for the "no vehicles" paths. */
export function withoutVehicles(pack: BrandPack): BrandPack {
	const customers = pack.providers.customers;
	if (!customers) throw new Error('pack has no customers provider');
	return {
		...pack,
		providers: { ...pack.providers, customers: { ...customers, vehiclesByCustomerId: async () => [] } },
	};
}
