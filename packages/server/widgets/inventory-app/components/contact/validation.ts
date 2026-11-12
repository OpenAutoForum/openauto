import { z } from 'zod';
import { contactCopy } from './contact-copy.js';

export type ContactMethod = 'email' | 'phone';

export type ContactDealerFormValues = {
	firstName: string;
	lastName: string;
	zipCode: string;
	preferredContactMethod: ContactMethod;
	emailAddress: string;
	phoneNumber: string;
	message: string;
	consent: boolean;
};

export const DEFAULT_CONTACT_DEALER_FORM_VALUES: ContactDealerFormValues = {
	firstName: '',
	lastName: '',
	zipCode: '',
	preferredContactMethod: 'email',
	emailAddress: '',
	phoneNumber: '',
	message: '',
	consent: false,
};

function normalizePhoneDigits(value: string): string {
	return value.replace(/\D/g, '');
}

function isValidPhone(value: string): boolean {
	const digits = normalizePhoneDigits(value);
	return digits.length === 10 || digits.length === 11;
}

export function createContactDealerFormSchema(locale = 'en-US', marketLocale = locale) {
	const copy = contactCopy(locale);
	const brazil = marketLocale.toLowerCase() === 'pt-br';
	const zipError = locale.startsWith('pt')
		? `Informe um ${brazil ? 'CEP válido com 8 dígitos' : 'código postal válido com 5 dígitos'}`
		: locale.startsWith('es')
			? `Ingresa un código postal válido de ${brazil ? 8 : 5} dígitos`
			: `Enter a valid ${brazil ? 8 : 5}-digit postal code`;
	return z
		.object({
			firstName: z.string().trim().min(1, copy.firstName),
			lastName: z.string().trim().min(1, copy.lastName),
			zipCode: z
				.string()
				.trim()
				.transform((value) => (brazil ? value.replace(/-/g, '') : value))
				.refine((value) => (brazil ? /^\d{8}$/ : /^\d{5}$/).test(value), zipError),
			preferredContactMethod: z.enum(['email', 'phone']),
			emailAddress: z.string().trim(),
			phoneNumber: z.string().trim(),
			message: z.string(),
			consent: z.boolean().refine((value) => value, { message: copy.consent }),
		})
		.superRefine((data, ctx) => {
			if (
				(data.preferredContactMethod === 'email' || data.emailAddress.length > 0) &&
				!z.email().safeParse(data.emailAddress).success
			) {
				ctx.addIssue({
					code: 'custom',
					message: copy.email,
					path: ['emailAddress'],
				});
			}
			if ((data.preferredContactMethod === 'phone' || data.phoneNumber.length > 0) && !isValidPhone(data.phoneNumber)) {
				ctx.addIssue({
					code: 'custom',
					message: copy.phone,
					path: ['phoneNumber'],
				});
			}
		});
}

/** Default US schema retained for non-localized integrations. */
export const contactDealerFormSchema = createContactDealerFormSchema();
