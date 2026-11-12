/**
 * Open Auto Standard — Identity & Contact Types
 *
 * Cross-domain identity value objects from spec §3.1: Name, ContactMethod,
 * Communication, Address. Used by customer, scheduling, and dealer contexts.
 */

import { z } from 'zod';
import { AddressTypeSchema, AddressUseTypeSchema, ContactMethodTypeSchema, ContactUseTypeSchema } from './enums.js';

export const NameSchema = z
	.object({
		firstName: z.string(),
		lastName: z.string(),
		prefix: z.string().optional(),
		suffix: z.string().optional(),
	})
	.describe(
		'STAR Service Booking API — Name. Note: STAR defines firstName and prefix as arrays; simplified to single strings for consumer context.',
	)
	.meta({ id: 'Name' });
export type Name = z.infer<typeof NameSchema>;

export const ContactMethodSchema = z
	.object({
		type: ContactMethodTypeSchema,
		value: z.string(),
		use: ContactUseTypeSchema.optional(),
		rank: z.number().int().optional(),
		preferredContactTime: z.string().optional(),
		consent: z.boolean().optional(),
	})
	.describe(
		'STAR Service Booking API — ContactMethod. Note: required fields are an Open Auto addition; STAR does not declare required.',
	)
	.meta({ id: 'ContactMethod' });
export type ContactMethod = z.infer<typeof ContactMethodSchema>;

export const CommunicationSchema = z
	.object({
		language: z.string(),
		preferred: z.boolean().optional(),
	})
	.describe('STAR Service Booking API — Communication (language preferences)')
	.meta({ id: 'Communication' });
export type Communication = z.infer<typeof CommunicationSchema>;

export const AddressSchema = z
	.object({
		use: AddressUseTypeSchema.optional(),
		type: AddressTypeSchema.optional(),
		address: z.array(z.string()),
		city: z.string(),
		state: z.string(),
		country: z.string(),
		postalCode: z.string(),
	})
	.describe('STAR Service Booking API — Address')
	.meta({ id: 'Address' });
export type Address = z.infer<typeof AddressSchema>;
