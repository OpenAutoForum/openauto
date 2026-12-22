import type { Client } from '@modelcontextprotocol/client';
import {
	type BrandPack,
	type BrandPackProviders,
	type Customer,
	type Dealer,
	loadBrandPack,
	type OpenAutoModule,
	type VehicleWithEngine,
} from '@openautoforum/brand-pack';
import { SearchProductsOutputSchema } from '@openautoforum/standards/comparison/operations';
import { DealerSearchOutputSchema } from '@openautoforum/standards/dealer/operations';
import {
	BookAppointmentOutputSchema,
	CancelAppointmentOutputSchema,
	GetAvailableSlotsOutputSchema,
	GetServiceOptionsOutputSchema,
	StartBookingOutputSchema,
	UpdateAppointmentOutputSchema,
} from '@openautoforum/standards/scheduling/operations';
import {
	InventoryGetListingOutputSchema,
	InventorySearchOutputSchema,
} from '@openautoforum/standards/vehicle/operations';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getSchedulingStore, resetActivePack } from '../pack/active-pack.js';
import { createInMemoryClient } from './client.js';

export { createInMemoryClient, type InMemoryClient } from './client.js';

export interface ConformanceOptions {
	/** Restrict the run to these modules. Modules the pack does not declare are ignored. */
	modules?: OpenAutoModule[];
	/** Conversation locales to exercise. Defaults to the pack's own `config.locales`. */
	locales?: string[];
}

const CUSTOMER_AND_DEALER_TOOLS = ['get_customer_profile', 'search_dealers'];
const OWNED_VEHICLE_TOOLS = ['get_customer_vehicles', 'get_vehicle_details'];
const SCHEDULER_TOOLS = [
	'get_service_operations',
	'get_booking_options',
	'get_available_time_slots',
	'get_appointments',
	'start_booking',
	'book_appointment',
	'start_cancellation',
	'cancel_appointment',
	'start_update',
	'update_appointment',
];
const INVENTORY_TOOLS = ['search_inventory', 'get_inventory_listing'];
const PROVIDER_FAILURE = 'conformance: provider failure';
const COMPARISON_TOOLS = ['search_products', 'get_product_trims', 'compare_products'];

type ToolResult = Awaited<ReturnType<Client['callTool']>>;
type Harness = Awaited<ReturnType<typeof createInMemoryClient>>;

function text(result: ToolResult): string {
	return (result.content as { text: string }[])[0]?.text ?? '';
}

function must<T>(value: T | undefined, what: string): T {
	if (value === undefined) throw new Error(`Conformance: the pack provides no ${what}`);
	return value;
}

/** Wraps one provider method so it rejects, to prove tools turn provider failures into MCP errors. */
function withFailingProvider<K extends keyof BrandPackProviders>(
	pack: BrandPack,
	key: K,
	method: string,
	extra: Partial<BrandPackProviders> = {},
): BrandPack {
	const provider = must(pack.providers[key], `${String(key)} provider`) as unknown as Record<string, unknown>;
	return {
		...pack,
		providers: {
			...pack.providers,
			...extra,
			[key]: {
				...provider,
				[method]: async () => {
					throw new Error(PROVIDER_FAILURE);
				},
			},
		},
	};
}

/** Registers beforeAll/afterAll that activate `pack` and expose a connected client for the enclosing suite. */
function useClient(pack: BrandPack, modules: OpenAutoModule[]) {
	const state = {} as Harness;
	beforeAll(async () => {
		Object.assign(state, await createInMemoryClient(pack, { modules: modules.join(',') }));
	});
	afterAll(async () => {
		await state.close();
		resetActivePack();
	});
	return state;
}

interface Fixtures {
	customer: Customer;
	vehicles: VehicleWithEngine[];
	vin: string;
	dealerId: string;
	/** A second customer who owns a vehicle, when the pack has one. */
	other?: Customer;
}

/** Everything a scenario needs, derived from the pack's own providers. */
async function deriveFixtures(pack: BrandPack): Promise<Fixtures> {
	const customers = must(pack.providers.customers, 'customers provider');
	const dealers = must(pack.providers.dealers, 'dealers provider');
	const owners: { customer: Customer; vehicles: VehicleWithEngine[] }[] = [];
	for (const candidate of await customers.list()) {
		const vehicles = await customers.vehiclesByCustomerId(candidate.id);
		if (vehicles.length > 0) owners.push({ customer: candidate, vehicles });
	}
	if (owners.length === 0) throw new Error('Conformance: the pack has no customer that owns a vehicle');
	const { customer, vehicles } = owners[0];
	const serviceDealers: Dealer[] = await dealers.serviceDealers();
	const dealer =
		serviceDealers.find((d) => d.id === customer.preferredDealerId) ?? must(serviceDealers[0], 'service dealer');
	return { customer, vehicles, vin: vehicles[0].vin, dealerId: dealer.id, other: owners[1]?.customer };
}

/** Secrets that must never reach a browser-readable widget resource. */
async function widgetForbiddenValues(pack: BrandPack): Promise<string[]> {
	const { policy } = loadBrandPack(pack).config;
	const values: string[] = Object.values(policy.instructions ?? {}).filter((v): v is string => typeof v === 'string');
	if (policy.productCatalogConstraint) values.push(JSON.stringify(policy.productCatalogConstraint));
	const customers = await pack.providers.customers?.list();
	for (const customer of customers ?? []) values.push(customer.email);
	return values.filter((value) => value.length > 0);
}

function coreScenarios(pack: BrandPack, modules: OpenAutoModule[]) {
	const config = loadBrandPack(pack).config;
	describe('core', () => {
		const t = useClient(pack, modules);

		it('lists get_system_capabilities and the pack name in the instructions', async () => {
			const names = (await t.client.listTools()).tools.map((tool) => tool.name);
			expect(names).toContain('get_system_capabilities');
			expect(t.client.getInstructions()).toContain(config.name);
		});

		it('registers only the tools of the enabled modules', async () => {
			const names = (await t.client.listTools()).tools.map((tool) => tool.name);
			const expected: [boolean, string[]][] = [
				[modules.includes('serviceScheduler'), SCHEDULER_TOOLS],
				[modules.includes('inventory'), INVENTORY_TOOLS],
				[modules.includes('productComparison'), COMPARISON_TOOLS],
				[modules.includes('serviceScheduler') || modules.includes('inventory'), CUSTOMER_AND_DEALER_TOOLS],
				[
					config.ownedVehicles && (modules.includes('serviceScheduler') || modules.includes('inventory')),
					OWNED_VEHICLE_TOOLS,
				],
			];
			for (const [enabled, tools] of expected) {
				for (const tool of tools) expect(names.includes(tool), `${tool} registration`).toBe(enabled);
			}
		});

		it('serves widget resources that carry the pack name and no pack data', async () => {
			const { resources } = await t.client.listResources();
			expect(resources.length).toBeGreaterThan(0);
			const forbidden = await widgetForbiddenValues(pack);
			for (const [index, resource] of resources.entries()) {
				const widget = await t.client.readResource({ uri: resource.uri });
				const html = widget.contents.map((c) => ('text' in c ? c.text : '')).join('\n');
				if (index === 0) expect(html).toContain(config.name);
				for (const value of forbidden) expect(html.includes(value), `${resource.uri} leaks pack data`).toBe(false);
			}
		});

		it('applies the shopping-scope instructions only to retailer packs', () => {
			const hasScope = t.client.getInstructions()?.includes('## RETAILER SHOPPING SCOPE');
			expect(hasScope).toBe(config.kind === 'retailer' && modules.includes('inventory'));
		});
	});
}

function dealerScenarios(pack: BrandPack, modules: OpenAutoModule[]) {
	describe('dealers', () => {
		const t = useClient(pack, modules);

		it('searches only the pack service dealers and keeps preferred dealers resolvable', async () => {
			const dealers = must(pack.providers.dealers, 'dealers provider');
			const known = (await dealers.serviceDealers()).map((d) => d.id);
			const result = await t.client.callTool({ name: 'search_dealers', arguments: {} });
			expect(result.isError, text(result)).toBeFalsy();
			const output = DealerSearchOutputSchema.parse(result.structuredContent);
			expect(output.count).toBeGreaterThan(0);
			expect(output.count).toBeLessThanOrEqual(known.length);
			for (const dealer of output.dealers) expect(known).toContain(dealer.dealerId);
			const all = new Set([...known, ...(await dealers.inventorySellers()).map((d) => d.id)]);
			for (const customer of (await pack.providers.customers?.list()) ?? []) {
				if (customer.preferredDealerId) expect(all.has(customer.preferredDealerId)).toBe(true);
			}
		});
	});
}

function schedulerScenarios(pack: BrandPack, modules: OpenAutoModule[], locales: string[]) {
	describe('serviceScheduler auth', () => {
		const t = useClient(pack, modules);

		it('rejects anonymous callers with an auth challenge', async () => {
			const anonymous = await t.client.callTool({ name: 'start_booking', arguments: {} });
			expect(anonymous.isError).toBe(true);
			expect(anonymous._meta).toHaveProperty('mcp/www_authenticate');
		});
	});

	describe('serviceScheduler lifecycle', () => {
		const t = useClient(pack, modules);
		let fx: Fixtures;
		let openTimes: string[] = [];
		let date = '';
		let appointmentId = '';
		const call = (name: string, args: Record<string, unknown>) => t.client.callTool({ name, arguments: args });

		beforeAll(async () => {
			fx = await deriveFixtures(pack);
		});

		it('starts a booking for the signed-in customer with their own vehicles only', async () => {
			t.signIn(fx.customer.id);
			const booking = await call('start_booking', {});
			expect(booking.isError, text(booking)).toBeFalsy();
			expect(StartBookingOutputSchema.parse(booking.structuredContent).SYSTEM_CONSTRAINT).toMatchObject({
				wizardDrivesFlow: true,
			});
			expect(booking._meta?.vehicles).toHaveLength(fx.vehicles.length);
			expect(booking.structuredContent).not.toHaveProperty('customer');
		});

		it('books a service offered by get_service_operations and stores the appointment', async () => {
			t.signIn(fx.customer.id);
			const { dealerId, vin } = fx;
			const services = await call('get_service_operations', { dealerId, vin });
			expect(services.isError, text(services)).toBeFalsy();
			const offered = GetServiceOptionsOutputSchema.parse(services.structuredContent).serviceOperations;
			const opCodeID = must(offered?.[0], `service operation offered for ${vin}`).opCodeID;

			// Book published capacity rather than assuming a weekday or opening hour.
			const slotsResult = await call('get_available_time_slots', {
				dealerId,
				vin,
				startDate: '2100-01-04',
				endDate: '2100-01-10',
			});
			expect(slotsResult.isError, text(slotsResult)).toBeFalsy();
			const slots = GetAvailableSlotsOutputSchema.parse(slotsResult.structuredContent);
			const day = slots.availableTimeslots.days.find((d) => (d.timeslots ?? []).filter((s) => s.isOpen).length >= 2);
			if (!day?.timeslots) throw new Error('Conformance: the pack publishes no day with two open slots');
			date = day.calendarDate;
			openTimes = day.timeslots.filter((s) => s.isOpen).map((s) => s.time);

			const bookedResult = await call('book_appointment', {
				dealerId,
				appointmentDate: date,
				appointmentTime: openTimes[0],
				customer: {
					identifier: fx.customer.id,
					name: { firstName: fx.customer.firstName, lastName: fx.customer.lastName },
				},
				vehicle: { vin },
				serviceOperations: [{ opCodeID }],
			});
			expect(bookedResult.isError, text(bookedResult)).toBeFalsy();
			const booked = BookAppointmentOutputSchema.parse(bookedResult.structuredContent);
			appointmentId = booked.appointment.appointmentId;
			expect(booked.appointment.vin).toBe(vin);
			expect(await getSchedulingStore().getById(appointmentId)).toMatchObject({ vin, appointmentTime: openTimes[0] });
			const reread = await call('get_appointments', { dealerId, vin });
			expect(reread.isError, text(reread)).toBeFalsy();
			expect(JSON.stringify(reread.structuredContent)).toContain(appointmentId);
		});

		it('denies another customer updating or cancelling the appointment', async (ctx) => {
			const other = fx.other;
			if (!other)
				return ctx.skip('the pack has only one customer with a vehicle, so ownership denial cannot be exercised');
			t.signIn(other.id);
			const { dealerId } = fx;
			const update = await call('update_appointment', {
				dealerId,
				appointmentId,
				updates: { appointmentTime: openTimes[1] },
			});
			expect(update.isError).toBe(true);
			const cancel = await call('cancel_appointment', { dealerId, appointmentId });
			expect(cancel.isError).toBe(true);
			expect(await getSchedulingStore().getById(appointmentId)).toMatchObject({ appointmentTime: openTimes[0] });
		});

		it('updates the appointment and the store reflects the new time', async () => {
			t.signIn(fx.customer.id);
			expect((await call('start_update', {})).isError).toBeFalsy();
			const updated = UpdateAppointmentOutputSchema.parse(
				(
					await call('update_appointment', {
						dealerId: fx.dealerId,
						appointmentId,
						updates: { appointmentTime: openTimes[1] },
					})
				).structuredContent,
			);
			expect(updated.appointment?.appointmentTime).toBe(openTimes[1]);
			expect(await getSchedulingStore().getById(appointmentId)).toMatchObject({ appointmentTime: openTimes[1] });
		});

		it('cancels the appointment and removes it from the store and listings', async () => {
			t.signIn(fx.customer.id);
			expect((await call('start_cancellation', {})).isError).toBeFalsy();
			const canceled = CancelAppointmentOutputSchema.parse(
				(await call('cancel_appointment', { dealerId: fx.dealerId, appointmentId })).structuredContent,
			);
			expect(canceled.success).toBe(true);
			expect(await getSchedulingStore().getById(appointmentId)).toBeUndefined();
			const listed = await call('get_appointments', { dealerId: fx.dealerId, vin: fx.vin });
			expect(JSON.stringify(listed.structuredContent ?? {})).not.toContain(appointmentId);
		});
	});

	describe('serviceScheduler locale', () => {
		const t = useClient(pack, modules);

		it.each(['start_booking', 'start_update', 'start_cancellation'])(
			'%s prioritizes the conversation locale argument over the host locale',
			async (name) => {
				const fx = await deriveFixtures(pack);
				t.signIn(fx.customer.id);
				const texts: string[] = [];
				for (const locale of locales) {
					const host = locales.find((l) => l !== locale) ?? 'en-US';
					const result = await t.client.callTool({
						name,
						arguments: { conversationLocale: locale },
						_meta: { 'openai/locale': host },
					});
					expect(result.isError, text(result)).toBeFalsy();
					expect(result.structuredContent).toMatchObject({ conversationLocale: locale });
					texts.push(text(result));
				}
				const fallback = await t.client.callTool({ name, arguments: {} });
				expect(fallback.isError, text(fallback)).toBeFalsy();
				expect((fallback.structuredContent as Record<string, unknown> | undefined)?.conversationLocale).toBeUndefined();
				if (locales.length > 1) expect(new Set(texts).size).toBeGreaterThan(1);
			},
		);
	});

	describe('serviceScheduler provider failure', () => {
		const t = useClient(withFailingProvider(pack, 'service', 'services'), modules);

		it('returns an MCP error instead of crashing the server', async () => {
			const fx = await deriveFixtures(pack);
			t.signIn(fx.customer.id);
			const result = await t.client.callTool({
				name: 'get_service_operations',
				arguments: { dealerId: fx.dealerId, vin: fx.vin },
			});
			expect(result.isError).toBe(true);
			expect(text(result)).not.toBe('');
			expect((await t.client.listTools()).tools.length).toBeGreaterThan(0);
		});
	});
}

function inventoryScenarios(pack: BrandPack, modules: OpenAutoModule[]) {
	const config = loadBrandPack(pack).config;
	describe('inventory', () => {
		const t = useClient(pack, modules);

		it('searches stock, opens a listing by key and rejects unknown keys', async () => {
			const stock = await must(pack.providers.inventory, 'inventory provider').list();
			expect(stock.length).toBeGreaterThan(0);
			const keys = new Set(stock.map((vehicle) => vehicle.vehicleKey));
			const tools = (await t.client.listTools()).tools;
			const listingTool = tools.find((tool) => tool.name === 'get_inventory_listing');
			expect(listingTool?._meta?.ui).toMatchObject({ visibility: ['model', 'app'] });
			expect(listingTool?.annotations?.readOnlyHint).toBe(true);

			const search = InventorySearchOutputSchema.parse(
				(await t.client.callTool({ name: 'search_inventory', arguments: {} })).structuredContent,
			);
			expect(search.totalResults).toBeLessThanOrEqual(stock.length);
			expect(search.results.length).toBeGreaterThan(0);
			for (const vehicle of search.results) expect(keys.has(vehicle.vehicleKey)).toBe(true);
			if (config.kind === 'oem') {
				expect(search.SYSTEM_CONSTRAINT).toMatchObject({ onlyRecommendBrand: true, brandScope: config.name });
				for (const field of ['retailerScope', 'inventoryIsLive', 'highlightGuidance'])
					expect(search.SYSTEM_CONSTRAINT).not.toHaveProperty(field);
				expect(search).not.toHaveProperty('presentation');
			}

			const first = search.results[0];
			const listing = InventoryGetListingOutputSchema.parse(
				(await t.client.callTool({ name: 'get_inventory_listing', arguments: { vehicleKey: first.vehicleKey } }))
					.structuredContent,
			);
			expect(listing.vehicleIdentifier.vin).toBe(first.vin);
			expect(listing.vehicleIdentifier.make).toBe(first.make);
			expect(listing.SYSTEM_CONSTRAINT).toMatchObject({
				doNotRepeatWidgetContent: true,
				answerExplicitDetailQuestions: true,
			});

			const unavailable = await t.client.callTool({
				name: 'get_inventory_listing',
				arguments: { vehicleKey: `${first.vehicleKey}-does-not-exist` },
			});
			expect(unavailable.isError).toBe(true);
		});
	});

	describe('inventory provider failure', () => {
		const t = useClient(withFailingProvider(pack, 'inventory', 'list'), modules);

		it('returns an MCP error instead of crashing the server', async () => {
			const result = await t.client.callTool({ name: 'search_inventory', arguments: {} });
			expect(result.isError).toBe(true);
			expect(text(result)).toContain(PROVIDER_FAILURE);
			expect((await t.client.listTools()).tools.length).toBeGreaterThan(0);
		});
	});
}

function comparisonScenarios(pack: BrandPack, modules: OpenAutoModule[], locales: string[]) {
	const config = loadBrandPack(pack).config;
	describe('productComparison', () => {
		const t = useClient(pack, modules);

		it('searches the catalog, lists trims and compares versions from the pack catalog', async (ctx) => {
			const versions = await must(pack.providers.catalog, 'catalog provider').versions();
			if (versions.length < 2) ctx.skip('the pack catalog has fewer than two versions, so nothing can be compared');
			const [first, second] = versions;
			const search = await t.client.callTool({
				name: 'search_products',
				arguments: { make: first.make, modelYear: Number(first.modelYear) },
			});
			expect(search.isError, text(search)).toBeFalsy();
			const constraint = SearchProductsOutputSchema.parse(search.structuredContent).SYSTEM_CONSTRAINT ?? {};
			// A retailer selling inventory scopes its catalog to its own stock unless the pack declares the constraint.
			if (config.kind === 'retailer' && modules.includes('inventory') && !config.policy.productCatalogConstraint)
				expect(constraint).toMatchObject({ retailerScope: config.name, catalogIsInventory: false });
			else if (config.kind === 'oem') expect(constraint).not.toHaveProperty('retailerScope');
			const trims = await t.client.callTool({
				name: 'get_product_trims',
				arguments: { make: first.make, model: first.model, modelYear: Number(first.modelYear) },
			});
			expect(trims.isError, text(trims)).toBeFalsy();
			const compared = await t.client.callTool({
				name: 'compare_products',
				arguments: { vehicleIds: [String(first.vehicleId), String(second.vehicleId)] },
			});
			expect(compared.isError, text(compared)).toBeFalsy();
		});

		it('reports the conversation locale it was asked for', async () => {
			const versions = await must(pack.providers.catalog, 'catalog provider').versions();
			for (const locale of locales) {
				const result = await t.client.callTool({
					name: 'search_products',
					arguments: { make: versions[0].make, conversationLocale: locale },
				});
				expect(result.isError, text(result)).toBeFalsy();
				expect(result.structuredContent).toMatchObject({ conversationLocale: locale });
			}
		});
	});

	describe('productComparison provider failure', () => {
		const t = useClient(withFailingProvider(pack, 'catalog', 'models'), modules);

		it('returns an MCP error instead of crashing the server', async () => {
			const versions = await must(pack.providers.catalog, 'catalog provider').versions();
			const result = await t.client.callTool({ name: 'search_products', arguments: { make: versions[0].make } });
			expect(result.isError).toBe(true);
			expect(text(result)).not.toBe('');
			expect((await t.client.listTools()).tools.length).toBeGreaterThan(0);
		});
	});
}

/**
 * Registers vitest suites proving `pack` works with the core. Each module's scenarios run only when that module
 * is both declared by the pack and allowed by `options.modules`. Every suite activates its own pack, and the
 * suites must run sequentially because the active pack is process-global.
 */
export function describeConformance(name: string, pack: BrandPack, options: ConformanceOptions = {}): void {
	const declared = loadBrandPack(pack).modules;
	const modules = options.modules ? declared.filter((m) => options.modules?.includes(m)) : declared;
	const locales = options.locales ?? loadBrandPack(pack).config.locales;

	describe(`conformance: ${name}`, () => {
		coreScenarios(pack, modules);
		if (modules.includes('serviceScheduler') || modules.includes('inventory')) dealerScenarios(pack, modules);
		if (modules.includes('serviceScheduler')) schedulerScenarios(pack, modules, locales);
		if (modules.includes('inventory')) inventoryScenarios(pack, modules);
		if (modules.includes('productComparison')) comparisonScenarios(pack, modules, locales);
	});
}
