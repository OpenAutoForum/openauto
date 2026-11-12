import { describe, expect, it } from 'vitest';
import { createContactDealerFormSchema, DEFAULT_CONTACT_DEALER_FORM_VALUES } from './validation.js';

const values = {
	...DEFAULT_CONTACT_DEALER_FORM_VALUES,
	firstName: 'Demo',
	lastName: 'Customer',
	zipCode: '01310-100',
	consent: true,
	emailAddress: 'demo@example.com',
};

describe('market-specific simulated contact validation', () => {
	it('accepts masked and unmasked Brazilian CEP and normalizes the submitted value', () => {
		const schema = createContactDealerFormSchema('pt-BR');
		for (const zipCode of ['01310-100', '01310100']) {
			expect(schema.parse({ ...values, zipCode }).zipCode).toBe('01310100');
		}
	});
	it('keeps five-digit postal validation for US and Mexico', () => {
		for (const locale of ['en-US', 'es-MX']) {
			const schema = createContactDealerFormSchema(locale);
			expect(schema.safeParse(values).success).toBe(false);
			expect(schema.safeParse({ ...values, zipCode: '90210' }).success).toBe(true);
		}
	});
	it('allows phone preference without email and still validates either supplied channel', () => {
		const schema = createContactDealerFormSchema('pt-BR');
		const phone = {
			...values,
			preferredContactMethod: 'phone',
			emailAddress: '',
			phoneNumber: '(11) 99999-0000',
		};
		expect(schema.safeParse(phone).success).toBe(true);
		expect(schema.safeParse({ ...phone, emailAddress: 'invalid' }).success).toBe(false);
		expect(schema.safeParse({ ...phone, phoneNumber: '' }).success).toBe(false);
		expect(schema.safeParse({ ...values, phoneNumber: '' }).success).toBe(true);
	});
	it('rejects whitespace names and associates Portuguese errors with their fields', () => {
		const result = createContactDealerFormSchema('pt-BR').safeParse({
			...values,
			firstName: ' ',
			zipCode: '12345',
			consent: false,
		});
		expect(result.success).toBe(false);
		if (!result.success) {
			expect(result.error.issues).toEqual(
				expect.arrayContaining([
					expect.objectContaining({
						path: ['firstName'],
						message: 'Informe seu nome',
					}),
					expect.objectContaining({
						path: ['zipCode'],
						message: 'Informe um CEP válido com 8 dígitos',
					}),
					expect.objectContaining({
						path: ['consent'],
						message: 'Confirme o consentimento para continuar',
					}),
				]),
			);
		}
	});
});

it('keeps the Brazilian market postal rule when conversation language changes', () => {
	const english = createContactDealerFormSchema('en-US', 'pt-BR');
	expect(english.parse(values).zipCode).toBe('01310100');
	const failed = english.safeParse({ ...values, zipCode: '12345' });
	expect(failed.success).toBe(false);
	if (!failed.success) expect(failed.error.issues[0].message).toContain('8-digit');
	const portugueseUS = createContactDealerFormSchema('pt-BR', 'en-US');
	expect(portugueseUS.safeParse({ ...values, zipCode: '90210' }).success).toBe(true);
});
