import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import type { BrandPack } from '@openauto/brand-pack';
import type { Appointment } from '@openauto/standards/scheduling';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getMarketConfig } from '../lib/locale-config.js';
import { getSchedulingStore, requireProvider, resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from '../test-support/harness.js';
import { testPack } from '../test-support/test-pack.js';
import { findSlot, text } from '../test-support/tool-helpers.js';

// A deployment whose default language and market are Brazilian Portuguese, km and BRL.
const ptPack: BrandPack = {
	...testPack,
	config: {
		...testPack.config,
		modules: ['serviceScheduler'],
		defaultLocale: 'pt-BR',
		market: {
			country: 'BR',
			currency: 'BRL',
			distanceUnit: 'km',
			odometerUnit: 'km',
			timezone: 'America/Sao_Paulo',
		},
	},
};

const DEALER = 'TD001';
const VIN = 'TESTVIN0000000001';

let client: Client;
let signIn: (id: string, scopes?: string[]) => void;
let close: () => Promise<void>;

function call(name: string, args: Record<string, unknown> = {}, locale?: string) {
	return client.callTool({
		name,
		arguments: args,
		...(locale && { _meta: { 'openai/locale': locale } }),
	});
}

describe('scheduler application-owned localization', () => {
	beforeEach(async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
		({ client, signIn, close } = await createTestClient(ptPack));
		signIn('cust-test-001');
	});
	afterEach(async () => {
		await close();
		resetActivePack();
		vi.useRealTimers();
	});

	it('publishes all titles/descriptions/invocations in the deployment default Portuguese', async () => {
		const { tools } = await client.listTools();
		expect(tools).toHaveLength(15);
		for (const tool of tools) {
			expect(tool.title).not.toMatch(/^(Get |Start |Book |Cancel |Update |List |Find )/);
			expect(tool.description).toBeTruthy();
			expect(tool._meta?.['openai/toolInvocation/invoking']).toBeTruthy();
			expect(tool._meta?.['openai/toolInvocation/invoked']).toBeTruthy();
		}
	});

	it.each([
		'start_booking',
		'start_update',
		'start_cancellation',
		'get_customer_profile',
		'get_customer_vehicles',
	])('%s uses the Portuguese default and an English host for response and constraints', async (name) => {
		const pt = await call(name);
		const en = await call(name, {}, 'en-US');
		expect(pt.isError).toBeFalsy();
		expect(en.isError).toBeFalsy();
		expect(text(pt)).not.toEqual(text(en));
		expect(JSON.stringify(pt.structuredContent)).not.toEqual(JSON.stringify(en.structuredContent));
		expect(JSON.stringify(en.structuredContent)).not.toMatch(/perguntas|agendar|seleções/);
	});

	it('localizes auth and denial errors without changing scope checks or challenge metadata', async () => {
		signIn('cust-test-001', ['profile']);
		const pt = await call('start_booking');
		const en = await call('start_booking', {}, 'en-US');
		expect(pt.isError).toBe(true);
		expect(en.isError).toBe(true);
		expect(text(pt)).toContain('Entre na sua conta');
		expect(text(en)).toContain('Authentication required');
		expect(pt._meta).toEqual(en._meta);
		signIn('cust-test-001');
		const args = { dealerId: '99999', vin: VIN };
		expect(text(await call('get_service_operations', args))).toContain('Contexto de agendamento');
		expect(text(await call('get_service_operations', args, 'en-US'))).toContain('Scheduling context');
	});

	it('preserves the pack market km for an English host and localizes structured service/transport labels', async () => {
		const args = { dealerId: DEALER, vin: VIN, mileage: 15000 };
		const pt = await call('get_service_operations', args);
		const en = await call('get_service_operations', args, 'en-US');
		expect(text(pt)).toContain('15.000 km');
		expect(text(en)).toContain('15,000 km');
		expect(JSON.stringify(pt.structuredContent)).toContain('Troca de Óleo Sintético');
		expect(JSON.stringify(en.structuredContent)).toContain('Synthetic Oil Change');
		expect(
			(en.structuredContent as { vehicleMaintenanceInterval: { intervalKilometers: number } })
				.vehicleMaintenanceInterval.intervalKilometers,
		).toBe(10000);
		expect(getMarketConfig('en-US')).toMatchObject({ currency: 'BRL', odometerUnit: 'km' });
		const options = await call('get_booking_options', { dealerId: DEALER, vin: VIN, opCodeIDs: ['SVC-001'] }, 'en-US');
		expect(JSON.stringify(options.structuredContent)).toContain('Loaner Vehicle');
		const ptOptions = await call('get_booking_options', { dealerId: DEALER, vin: VIN, opCodeIDs: ['SVC-001'] });
		expect(JSON.stringify(ptOptions.structuredContent)).toContain('Veículo de Cortesia');
	});

	it.each([undefined, 'en-US'])('localizes booking and cancellation confirmations for %s', async (locale) => {
		const time = await findSlot(client, DEALER, '2027-01-04');
		const booked = await call(
			'book_appointment',
			{
				dealerId: DEALER,
				appointmentDate: '2027-01-04',
				appointmentTime: time,
				customer: { identifier: 'cust-test-001', name: { firstName: 'Taylor', lastName: 'Morgan' } },
				vehicle: { vin: VIN },
				serviceOperations: [{ opCodeID: 'SVC-001' }],
				transport: { code: 'loaner' },
			},
			locale,
		);
		expect(booked.isError, text(booked)).toBeFalsy();
		expect(text(booked)).toContain(locale ? 'Appointment booked' : 'Agendamento realizado');
		const appointment = (booked.structuredContent as { appointment: Appointment }).appointment;
		expect(appointment.serviceOperations?.[0]?.opCodeDescription).toBe(
			locale ? 'Synthetic Oil Change' : 'Troca de Óleo Sintético',
		);
		expect(appointment.transport?.name).toBe(locale ? 'Loaner Vehicle' : 'Veículo de Cortesia');
		const cancelled = await call(
			'cancel_appointment',
			{ dealerId: DEALER, appointmentId: appointment.appointmentId },
			locale,
		);
		expect(cancelled.isError, text(cancelled)).toBeFalsy();
		expect(text(cancelled)).toContain(locale ? 'has been cancelled' : 'cancelado');
	});

	it('rereads appointment labels by ID and VIN, preserving historical prices, comments and store state, including comments-only updates', async () => {
		const service = requireProvider('service');
		const [ptService] = await service.services('pt-BR');
		const ptTransport = (await service.transportOptions('pt-BR')).find((t) => t.code === 'loaner');
		const time = await findSlot(client, DEALER, '2027-01-04');
		const seeded = await getSchedulingStore().create(
			{
				dealerId: DEALER,
				appointmentDate: '2027-01-04',
				appointmentTime: time ?? '',
				customer: { identifier: 'cust-test-001', name: { firstName: 'Taylor', lastName: 'Morgan' } },
				vehicle: { vin: VIN },
				serviceOperations: [{ ...ptService, price: 123, customerComments: 'Não traduzir meu comentário' }],
				transport: { code: 'loaner', name: ptTransport?.name ?? '', comments: 'Endereço Rua Canônica' },
				additionalComments: 'Modelo e endereço canônicos',
			},
			'America/New_York',
		);
		for (const selector of [{ appointmentId: seeded.appointmentId }, { vin: VIN }]) {
			const result = await call('get_appointments', { dealerId: DEALER, ...selector }, 'en-US');
			const appointment = (result.structuredContent as { appointments: Appointment[] }).appointments[0];
			expect(appointment?.serviceOperations?.[0]).toMatchObject({
				opCodeDescription: 'Synthetic Oil Change',
				price: 123,
				customerComments: 'Não traduzir meu comentário',
			});
			expect(appointment?.transport).toMatchObject({ name: 'Loaner Vehicle', comments: 'Endereço Rua Canônica' });
			expect(appointment?.additionalComments).toBe('Modelo e endereço canônicos');
		}
		const updated = await call(
			'update_appointment',
			{ dealerId: DEALER, appointmentId: seeded.appointmentId, updates: { additionalComments: 'Novo comentário' } },
			'en-US',
		);
		expect(updated.isError, text(updated)).toBeFalsy();
		expect(
			(updated.structuredContent as { appointment: Appointment }).appointment.serviceOperations?.[0],
		).toMatchObject({
			opCodeDescription: 'Synthetic Oil Change',
			price: 123,
		});
		expect((await getSchedulingStore().getById(seeded.appointmentId))?.serviceOperations?.[0]?.opCodeDescription).toBe(
			'Troca de Óleo Sintético',
		);
		const reread = await call('get_appointments', { dealerId: DEALER, appointmentId: seeded.appointmentId });
		expect(JSON.stringify(reread.structuredContent)).toContain('Troca de Óleo Sintético');
	});
});
