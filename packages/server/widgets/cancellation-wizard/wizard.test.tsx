import { type ComponentType, createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IntlProvider } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';
import messages from '../shared/i18n/appointment-messages.js';
import { ReviewStep } from './steps/ReviewStep.js';
import { STEP_CONFIG, type StandardAppointment } from './types.js';

vi.mock('../shared/utils/formatters.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../shared/utils/formatters.js')>()),
	getSchedulerFormatterOptions: (locale: string) => ({
		locale,
		currencyCode: 'BRL',
		distanceUnit: 'km',
	}),
}));
const appointment = {
	appointmentId: 'DEMO-1',
	dealerId: 'DEMO1',
	vin: '1DEMO000000000001',
	appointmentDate: '2027-01-14',
	appointmentTime: '10:30',
	appointmentTimezone: 'America/Sao_Paulo',
	estimatedTotal: {
		value: 125.75,
		currencyCode: 'BRL',
		displayValue: '$125.75',
	},
} as StandardAppointment;
const TestIntlProvider = IntlProvider as unknown as ComponentType<{
	locale: string;
	messages: Record<string, string>;
	children?: ReactNode;
}>;
function render(locale: keyof typeof messages, error: string | null = null) {
	return renderToStaticMarkup(
		createElement(
			TestIntlProvider,
			{ locale, messages: messages[locale] },
			createElement(ReviewStep, {
				appointment,
				vehicles: [],
				onCancel: () => {},
				isCancelling: false,
				error,
			}),
		),
	);
}
describe('cancellation review', () => {
	it('renders irreversible warning and confirmation in Brazilian Portuguese', () => {
		const html = render('pt-BR');
		expect(html).toContain('O cancelamento é permanente');
		expect(html).toContain('Cancelar agendamento permanentemente');
		expect(html).toContain('Final do chassi');
		expect(html).toContain('125,75');
		expect(html).not.toContain('$125.75');
	});
	it('uses market currency with English host language and ignores stale displayValue', () => {
		const html = render('en-US');
		expect(html).toContain('R$');
		expect(html).toContain('125.75');
	});
	it('never displays raw provider errors', () => {
		const html = render('es-MX', 'Private provider error');
		expect(html).toContain('No se pudo cancelar');
		expect(html).not.toContain('Private provider error');
	});
	it('all step labels are resolvable in all supported locales', () => {
		for (const locale of Object.values(messages))
			for (const step of Object.values(STEP_CONFIG)) expect(locale[step.label]).toBeTruthy();
	});
});
