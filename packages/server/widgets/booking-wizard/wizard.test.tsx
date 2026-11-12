import { type ComponentType, createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createIntl, createIntlCache, IntlProvider } from 'react-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '../shared/i18n/booking-messages.js';
import sharedMessages from '../shared/i18n/shared-scheduler-messages.js';
import { wizardReducer } from './hooks/useWizardState.js';
import { DealerStep } from './steps/DealerStep.js';
import { ReviewStep } from './steps/ReviewStep.js';
import { ServiceStep } from './steps/ServiceStep.js';
import { TimeSlotStep } from './steps/TimeSlotStep.js';
import { TransportStep } from './steps/TransportStep.js';
import { VehicleStep } from './steps/VehicleStep.js';
import { type HelpContext, INITIAL_WIZARD_STATE } from './types.js';
import {
	bookingDateRange,
	bookingOdometer,
	bookingTimezone,
	buildCompletionMessage,
	buildHelpPrompt,
	flattenTimeslots,
	formatBookingDate,
	formatBookingMetric,
	formatBookingPrice,
	mapTransportOptions,
	recommendationMileage,
	translatedStepConfig,
} from './utils.js';

const noop = () => {};
const market = {
	country: 'BR',
	currency: 'BRL',
	distanceUnit: 'km',
	timezone: 'America/Sao_Paulo',
};
const Provider = IntlProvider as unknown as ComponentType<{
	locale: string;
	messages: Record<string, string>;
	children?: ReactNode;
}>;
const render = (node: ReactNode, locale: keyof typeof messages = 'pt-BR') =>
	renderToStaticMarkup(
		createElement(Provider, { locale, messages: { ...messages[locale], ...sharedMessages[locale] } }, node),
	);
function configureMarket() {
	vi.stubGlobal('window', { __OPEN_AUTO_CONFIG__: { market } });
}
afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe('booking localization and market invariants', () => {
	it('has complete message parity and valid ICU for every locale', () => {
		for (const locale of Object.keys(messages) as Array<keyof typeof messages>) {
			expect(Object.keys(messages[locale]).sort()).toEqual(Object.keys(messages['en-US']).sort());
			const intl = createIntl({ locale, messages: messages[locale] }, createIntlCache());
			for (const id of Object.keys(messages[locale])) {
				expect(id.startsWith('booking.')).toBe(true);
				expect(() =>
					intl.formatMessage(
						{ id },
						{
							count: 2,
							minutes: 30,
							name: 'Demo',
							date: 'date',
							time: 'time',
							timezone: market.timezone,
							section: 'section',
							vin: '123',
							confirmation: 'DEMO',
							id: '123',
							step: 'step',
							question: 'question',
							selections: '{}',
							options: '{}',
							locale,
						},
					),
				).not.toThrow();
			}
		}
	});
	it('renders all empty states in Portuguese and never exposes provider error text', () => {
		const nodes = [
			<VehicleStep key="vehicle" vehicles={[]} selectedVin={null} onSelect={noop} onHelp={noop} />,
			<DealerStep key="dealer" dealers={[]} selectedDealerId={null} onSelect={noop} onHelp={noop} />,
			<ServiceStep key="services" services={[]} selectedIds={[]} onSelect={noop} onContinue={noop} onHelp={noop} />,
			<TimeSlotStep
				key="time"
				slots={[]}
				selectedSlot={null}
				onSelect={noop}
				onHelp={noop}
				timezone={market.timezone}
			/>,
			<TransportStep key="transport" options={[]} selectedCode={null} onSelect={noop} onHelp={noop} />,
		];
		for (const node of nodes) {
			const html = render(node);
			expect(html).toMatch(/Nenhum/);
			expect(html).not.toMatch(/No vehicles|No dealers|No services|No time|No transportation/);
		}
		for (const node of [
			<DealerStep
				key="dealer"
				dealers={[]}
				selectedDealerId={null}
				onSelect={noop}
				onHelp={noop}
				error="private token secret"
				onRetry={noop}
			/>,
			<ServiceStep
				key="services"
				services={[]}
				selectedIds={[]}
				onSelect={noop}
				onContinue={noop}
				onHelp={noop}
				error="private token secret"
				onRetry={noop}
			/>,
			<TimeSlotStep
				key="time"
				slots={[]}
				selectedSlot={null}
				onSelect={noop}
				onHelp={noop}
				error="private token secret"
				onRetry={noop}
			/>,
			<TransportStep
				key="transport"
				options={[]}
				selectedCode={null}
				onSelect={noop}
				onHelp={noop}
				error="private token secret"
				onRetry={noop}
			/>,
		]) {
			const html = render(node);
			expect(html).toContain('Tentar novamente');
			expect(html).not.toContain('private token secret');
		}
	});
	it('keeps BRL and raw kilometers when host language is English', () => {
		configureMarket();
		expect(formatBookingPrice(123.45, 'en-US')).toMatch(/R\$123\.45/);
		expect(formatBookingMetric({ value: 10000, uom: 'km' }, 'en-US')).toBe('10,000 km');
		expect(formatBookingMetric(10000, 'en-US')).toBe('10,000 km');
		expect(bookingOdometer({ value: 10000, uom: 'km' })).toEqual({
			value: 10000,
			uom: 'km',
		});
		expect(recommendationMileage({ value: 10000, uom: 'km' })).toEqual({
			mileage: 10000,
			mileageUnit: 'km',
		});
		expect(recommendationMileage(10000)).toEqual({
			mileage: 10000,
			mileageUnit: 'km',
		});
		expect(mapTransportOptions([{ code: 'demo', name: 'Demo', estimatedCost: 12.34 }])[0].currency).toBe('BRL');
	});
	it('uses dealer timezone for today and excludes elapsed slots across UTC midnight', () => {
		configureMarket();
		const now = new Date('2026-10-28T01:00:00Z');
		expect(bookingDateRange(market.timezone, now)).toEqual({
			startDate: '2026-10-27',
			endDate: '2026-11-10',
		});
		expect(bookingTimezone({ timezone: 'America/Manaus' })).toBe('America/Manaus');
		expect(bookingTimezone()).toBe(market.timezone);
		expect(
			flattenTimeslots(
				[
					{
						date: '2026-10-27',
						isOpen: true,
						timeslots: [
							{ time: '21:00', isAvailable: true },
							{ time: '23:00', isAvailable: true },
						],
					},
				],
				market.timezone,
				now,
			).map((slot) => slot.isAvailable),
		).toEqual([false, true]);
		expect(formatBookingDate('2026-10-27', 'en-US')).toContain('27');
	});
	it('renders populated review and vehicle with translated labels, prices and accessibility', () => {
		configureMarket();
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-10-27T12:00:00Z'));
		const vehicle = {
			vin: 'DEMO0000000000001',
			make: 'Sample Motors',
			model: 'Kestrix',
			year: 2026,
			odometer: { value: 12000, uom: 'km' },
			primary: true,
		};
		const html = render(
			<VehicleStep key="vehicle" vehicles={[vehicle]} selectedVin={vehicle.vin} onSelect={noop} onHelp={noop} />,
		);
		expect(html).toContain('Selecione seu veículo');
		expect(html).toContain('12.000 km');
		expect(html).toContain('Principal');
		const review = render(
			<ReviewStep
				customer={{
					id: 'demo',
					firstName: 'Demo',
					lastName: 'Demo',
					email: 'demo@example.test',
				}}
				vehicle={vehicle}
				dealer={{
					id: 'DEMO1',
					name: 'Demo',
					address: { street: 'Demo', city: 'São Paulo', state: 'SP' },
					timezone: market.timezone,
				}}
				services={[
					{
						id: 'demo',
						name: 'Demo',
						priceEstimate: { amount: 123.45, currency: 'BRL' },
					},
				]}
				slot={{ date: '2026-10-28', time: '10:00' }}
				transport={{
					code: 'waiter',
					name: 'Demo',
					description: '',
					isValet: false,
					isLoanerAvailable: false,
					estimatedCost: 0,
					currency: 'BRL',
					isAvailable: true,
				}}
				notes=""
				onNotesChange={noop}
				onBook={noop}
				onHelp={noop}
				onEditStep={noop}
			/>,
		);
		expect(review).toContain('Confirme suas escolhas');
		expect(review).toContain('123,45');
		expect(review).toContain('America/Sao_Paulo');
		expect(review).toContain('Observações adicionais');
		expect(review).toContain('Nenhuma reserva real é efetuada');
		expect(review).toContain('Não é um serviço nem um plano oficial');
		expect(review).not.toContain('Review your appointment');
	});
	it('localizes stable help and completion markers and includes locale instructions', () => {
		const intl = createIntl({ locale: 'pt-BR', messages: messages['pt-BR'] }, createIntlCache());
		const context: HelpContext = {
			currentStep: 'vehicle',
			selections: {},
			visibleOptions: {},
		};
		expect(buildCompletionMessage(intl, 'DEMO123')).toBe(
			'[BOOKING COMPLETE] Agendamento confirmado: DEMO123\nResponda em pt-BR.',
		);
		const prompt = buildHelpPrompt(intl, 'Minha pergunta', context);
		expect(prompt).toContain('[BOOKING WIZARD HELP REQUEST]');
		expect(prompt).toContain('Minha pergunta');
		expect(prompt).toContain('Não avance');
		expect(prompt).toContain('Responda em pt-BR.');
		expect(translatedStepConfig(intl).dealer.label).toBe('Concessionária');
	});
	it('resets downstream selections without mutating service arrays', () => {
		const ids = ['b', 'a'];
		const incoming = ['c', 'a'];
		const result = wizardReducer(
			{
				...INITIAL_WIZARD_STATE,
				serviceIds: ids,
				slot: { date: '2026-10-28', time: '10:00' },
				transportCode: 'waiter',
			},
			{ type: 'SET_SERVICES', serviceIds: incoming },
		);
		expect(ids).toEqual(['b', 'a']);
		expect(incoming).toEqual(['c', 'a']);
		expect(result.slot).toBeNull();
		expect(result.transportCode).toBeNull();
	});
});
