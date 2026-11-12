import { type ComponentType, createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IntlProvider } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';
import messages from '../i18n/shared-scheduler-messages.js';
import { SelectAppointmentStep } from './SelectAppointmentStep.js';
import { SelectableCard, SelectedCheckmark } from './SelectableCard.js';
import { type DealerStepDealer, SelectDealerStep } from './SelectDealerStep.js';
import { ErrorState } from './StepStates.js';

const context = vi.hoisted(() => ({ locale: 'en-US' }));
vi.mock('../hooks/use-display-mode', () => ({
	useLocale: () => context.locale,
}));
vi.mock('../utils/formatters', async (importOriginal) => ({
	...(await importOriginal<typeof import('../utils/formatters')>()),
	getMarket: () => ({
		country: 'BR',
		currency: 'BRL',
		distanceUnit: 'km',
		odometerUnit: 'km',
		timezone: 'America/Sao_Paulo',
	}),
}));

const TestIntlProvider = IntlProvider as unknown as ComponentType<{
	locale: string;
	messages: Record<string, string>;
	children?: ReactNode;
}>;
function render(locale: keyof typeof messages, child: ReactNode) {
	context.locale = locale;
	return renderToStaticMarkup(createElement(TestIntlProvider, { locale, messages: messages[locale] }, child));
}
const dealer = (id: string, distance?: DealerStepDealer['distance']): DealerStepDealer => ({
	id,
	name: id,
	distance,
	phone: '555-0100',
	address: {
		street: 'Demo Street',
		city: 'Demo City',
		state: 'SP',
		zipCode: '00000',
	},
});
const dealerProps = {
	customer: {},
	selectedDealerId: null,
	onSelect: () => {},
	isLoading: false,
};
const appointmentProps = {
	appointments: [
		{
			id: 'A1',
			dealerId: 'D1',
			dealerName: 'Demo Dealer',
			appointmentDate: '2027-01-14',
			appointmentTime: '10:30',
			vin: 'DEMO123456',
			services: [],
		},
	],
	vehicles: [],
	selectedAppointmentId: 'A1',
	onSelect: () => {},
	isLoading: false,
	appointmentsLoaded: true,
};

describe('shared scheduler components', () => {
	it.each(['en-US', 'es-MX', 'pt-BR'] as const)('localizes defaults and accessible labels in %s', (locale) => {
		const html = render(locale, createElement(SelectAppointmentStep, appointmentProps));
		for (const id of [
			'scheduler.appointment.title',
			'scheduler.appointment.subtitle',
			'scheduler.appointment.service',
			'scheduler.date',
			'scheduler.location',
			'scheduler.vehicle',
			'scheduler.selected',
		]) {
			expect(html).toContain(messages[locale][id]);
		}
		expect(html).toContain('aria-pressed="true"');
		expect(html).toContain(locale === 'pt-BR' ? ' às ' : locale === 'es-MX' ? ' a las ' : ' at ');
		const empty = render(locale, createElement(SelectDealerStep, { ...dealerProps, dealers: [] }));
		expect(empty).toContain(messages[locale]['scheduler.dealer.emptyTitle']);
		expect(empty).toContain(messages[locale]['scheduler.dealer.emptyMessage']);
		const retry = render(
			locale,
			createElement(ErrorState, {
				title: 'Demo error',
				message: 'Demo message',
				onRetry: () => {},
			}),
		);
		expect(retry).toContain(messages[locale]['scheduler.retry']);
	});

	it('preserves English defaults and caller overrides', () => {
		const html = render(
			'en-US',
			createElement(SelectDealerStep, {
				...dealerProps,
				dealers: [dealer('Demo')],
			}),
		);
		expect(html).toContain('Select Service Center');
		expect(html).toContain('Choose the dealer where your appointment is scheduled');
		const custom = render(
			'pt-BR',
			createElement(SelectAppointmentStep, {
				...appointmentProps,
				appointments: [],
				emptyTitle: 'Custom title',
				emptyMessage: 'Custom message',
			}),
		);
		expect(custom).toContain('Custom title');
		expect(custom).toContain('Custom message');
	});

	it('compares metric distances in a common unit without mutating or reinterpreting source measures', () => {
		const dealers = [
			dealer('Far miles', 5),
			dealer('Missing'),
			dealer('Near kilometers', { value: 6, uom: 'km' }),
			dealer('Preferred', { value: 30, uom: 'km' }),
		];
		const html = render(
			'en-US',
			createElement(SelectDealerStep, {
				...dealerProps,
				dealers,
				customer: { preferredDealerId: 'Preferred' },
			}),
		);
		expect(html.indexOf('Preferred')).toBeLessThan(html.indexOf('Near kilometers'));
		expect(html.indexOf('Near kilometers')).toBeLessThan(html.indexOf('Far miles'));
		expect(html.indexOf('Far miles')).toBeLessThan(html.indexOf('Missing'));
		expect(html).toContain('6 km');
		expect(dealers.map(({ id }) => id)).toEqual(['Far miles', 'Missing', 'Near kilometers', 'Preferred']);
	});

	it('localizes dealer badges and SVG titles', () => {
		const html = render(
			'pt-BR',
			createElement(SelectDealerStep, {
				...dealerProps,
				dealers: [dealer('Demo', { value: 4, uom: 'km' })],
				customer: { preferredDealerId: 'Demo' },
				selectedDealerId: 'Demo',
			}),
		);
		for (const id of [
			'scheduler.dealer.title',
			'scheduler.dealer.subtitle',
			'scheduler.dealer.preferred',
			'scheduler.distance',
			'scheduler.phone',
			'scheduler.selected',
		])
			expect(html).toContain(messages['pt-BR'][id]);
	});

	it('keeps appointment loading states hidden', () => {
		expect(
			render(
				'en-US',
				createElement(SelectAppointmentStep, {
					...appointmentProps,
					appointmentsLoaded: false,
				}),
			),
		).toBe('');
		expect(
			render(
				'en-US',
				createElement(SelectAppointmentStep, {
					...appointmentProps,
					isLoading: true,
				}),
			),
		).toBe('');
	});

	it('exposes disabled selection and translated selected status', () => {
		const html = render(
			'es-MX',
			<SelectableCard id="Demo" isSelected isDisabled onSelect={() => {}}>
				<SelectedCheckmark />
			</SelectableCard>,
		);
		expect(html).toContain('disabled=""');
		expect(html).toContain('aria-pressed="true"');
		expect(html).toContain('Seleccionado');
	});
});
