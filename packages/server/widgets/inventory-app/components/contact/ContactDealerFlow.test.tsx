import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createIntl, RawIntlProvider } from 'react-intl';
import { describe, expect, it } from 'vitest';
import en from '../../../shared/i18n/messages/en-US.js';
import es from '../../../shared/i18n/messages/es-MX.js';
import pt from '../../../shared/i18n/messages/pt-BR.js';
import { ContactDealerFlow } from './ContactDealerFlow.js';

describe('simulated dealer inquiry', () => {
	it.each([
		['en-US', en],
		['pt-BR', pt],
		['es-MX', es],
	] as const)('discloses simulation in the form and confirmation for %s', (locale, messages) => {
		for (const mode of ['form', 'success'] as const) {
			const html = renderToStaticMarkup(
				createElement(
					RawIntlProvider,
					{ value: createIntl({ locale, messages }) },
					createElement(ContactDealerFlow, {
						selectedVehicle: null,
						selectedVehicleSummary: {
							vehicleKey: 'demo',
							statusLabel: 'AVAILABLE',
							dealerName: 'Demo Dealer',
						},
						fallbackBrand: 'Demo',
						isDesktop: true,
						mode,
						onSubmit: () => {},
					}),
				),
			);
			expect(html).toContain(messages['contact.dealer.simulationNotice']);
			if (mode === 'success') {
				expect(html).toContain(messages['contact.dealer.confirmation.title']);
				expect(html).toContain(messages['contact.dealer.confirmation.body'].replace('{dealerName}', 'Demo Dealer'));
			}
		}
	});
});
