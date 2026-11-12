import { type ComponentType, createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IntlProvider } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';
import messages from '../shared/i18n/appointment-messages.js';
import { DateTimeEditor, EditDetailsStep } from './steps/EditDetailsStep.js';
import { ReviewChangesStep } from './steps/ReviewChangesStep.js';
import { type Appointment, getEffectiveValue, STEP_CONFIG } from './types.js';

// Isolate the presentational components from the concurrent shared formatter implementation.
vi.mock('../shared/utils/formatters.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../shared/utils/formatters.js')>()),
	getMarket: () => ({
		currencyCode: 'BRL',
		distanceUnit: 'km',
		timezone: 'America/Sao_Paulo',
	}),
	getSchedulerFormatterOptions: (locale: string) => ({
		locale,
		currencyCode: 'BRL',
		distanceUnit: 'km',
	}),
	isAppointmentFuture: () => true,
}));

const appointment: Appointment = {
	appointmentId: 'DEMO-1',
	status: 'SCHEDULED',
	dealerId: 'DEMO1',
	vin: '1DEMO000000000001',
	appointmentDate: '2027-01-14',
	appointmentTime: '10:30',
	appointmentTimezone: 'America/Sao_Paulo',
	serviceOperations: [{ opCodeID: 'OIL', serviceOperationsDescription: 'Troca de óleo' }],
	additionalComments: 'Keep this user text',
};
const noop = () => {};
const TestIntlProvider = IntlProvider as unknown as ComponentType<{
	locale: string;
	messages: Record<string, string>;
	children?: ReactNode;
}>;
function render(node: React.ReactNode, locale: keyof typeof messages = 'pt-BR') {
	return renderToStaticMarkup(createElement(TestIntlProvider, { locale, messages: messages[locale] }, node));
}

describe('update wizard localization', () => {
	it('has catalog parity and localized step configuration', () => {
		const ids = Object.keys(messages['en-US']).sort();
		for (const locale of ['pt-BR', 'es-MX'] as const) expect(Object.keys(messages[locale]).sort()).toEqual(ids);
		for (const step of Object.values(STEP_CONFIG)) expect(messages['pt-BR'][step.label]).toBeTruthy();
	});
	it('renders Brazilian review, preserves user copy, and never renders raw errors', () => {
		const html = render(
			createElement(ReviewChangesStep, {
				appointment,
				vehicles: [],
				editedFields: {},
				onConfirm: noop,
				onGoBack: noop,
				isUpdating: false,
				error: 'SECRET INTERNAL ERROR',
			}),
		);
		expect(html).toContain('Revisar alterações');
		expect(html).toContain('Keep this user text');
		expect(html).toContain('Não foi possível alterar');
		expect(html).not.toContain('SECRET INTERNAL ERROR');
	});
	it('preserves intentional removal of comments', () => {
		expect(getEffectiveValue('additionalComments', { additionalComments: '' }, appointment)).toBe('');
		const html = render(
			createElement(ReviewChangesStep, {
				appointment,
				vehicles: [],
				editedFields: { additionalComments: '' },
				onConfirm: noop,
				onGoBack: noop,
				isUpdating: false,
				error: null,
			}),
		);
		expect(html).toContain('1 alteração pendente');
	});
	it('does not reinterpret Brazilian service prices when host language is English', () => {
		const html = render(
			createElement(EditDetailsStep, {
				appointment,
				vehicles: [],
				editedFields: {},
				editingField: 'services',
				onStartEditing: noop,
				onCancelEditing: noop,
				onSetDateTime: noop,
				onSetServices: noop,
				onSetTransport: noop,
				onSetComments: noop,
				onGoToReview: noop,
				availableServices: [{ opCodeID: 'OIL', price: 125.75 }],
				availableTimeSlots: [],
				availableTransportOptions: [],
				isLoadingServices: false,
				isLoadingTimeSlots: false,
				isLoadingTransport: false,
			}),
			'en-US',
		);
		expect(html).toContain('R$');
		expect(html).toContain('125.75');
		expect(html).toContain('Select services');
	});
	it('requires an actual slot selection instead of saving the old time with a new date', () => {
		const html = render(
			createElement(DateTimeEditor, {
				slots: [{ date: '2027-01-14', time: '09:00', isAvailable: true }],
				isLoading: false,
				timezone: 'America/Sao_Paulo',
				onSave: noop,
				onCancel: noop,
			}),
		);
		expect(html).toContain('aria-label="Horário"');
		expect(html).toMatch(/<button[^>]*disabled=""[^>]*><span[^>]*>Salvar<\/span><\/button>/);
	});
	it('localizes empty slots and Spanish review', () => {
		const html = render(
			createElement(DateTimeEditor, {
				slots: [],
				isLoading: false,
				timezone: 'America/Sao_Paulo',
				onSave: noop,
				onCancel: noop,
			}),
		);
		expect(html).toContain('Nenhum horário disponível');
		const spanish = render(
			createElement(ReviewChangesStep, {
				appointment,
				vehicles: [],
				editedFields: {},
				onConfirm: noop,
				onGoBack: noop,
				isUpdating: true,
				error: null,
			}),
			'es-MX',
		);
		expect(spanish).toContain('Actualizando');
	});
});
