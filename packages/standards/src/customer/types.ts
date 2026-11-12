/**
 * Open Auto Standard — Customer Bounded Context (domain types)
 *
 * Customer-facing types from spec §3.1: CustomerVehicle, AppointmentCustomer, Customer.
 * Separated from contracts.ts to avoid a circular import (contracts.ts imports CustomerVehicleSchema).
 */

import { z } from 'zod';
import {
	AddressSchema,
	CommunicationSchema,
	ContactMethodSchema,
	MetricValueSchema,
	NameSchema,
} from '../shared/index.js';

// ── CustomerVehicle ──────────────────────────────────────────────────

export const CustomerVehicleSchema = z
	.object({
		vehicleKey: z.string(),
		vin: z.string(),
		make: z.string(),
		model: z.string(),
		modelYear: z.string(),
		trim: z.string().optional(),
		color: z.string().optional(),
		isPrimary: z.boolean(),
		odometer: MetricValueSchema.optional(),
		stockImage: z.string().url().optional(),
	})
	.describe(
		'[Open Auto extension] Customer-facing vehicle view combining STAR VehicleIdentifier fields with isPrimary flag.',
	)
	.meta({ id: 'CustomerVehicle' });
export type CustomerVehicle = z.infer<typeof CustomerVehicleSchema>;

// ── AppointmentCustomer ──────────────────────────────────────────────

export const AppointmentCustomerSchema = z
	.object({
		name: NameSchema,
		contactMethod: z.array(ContactMethodSchema).min(1),
		address: AddressSchema.optional(),
		emailDeclined: z.boolean().optional(),
		communication: z.array(CommunicationSchema).optional(),
	})
	.describe(
		'[Open Auto type] Input variant of Customer for appointment requests. STAR uses Customer for both; identifier is server-assigned so not required on input.',
	)
	.meta({ id: 'AppointmentCustomer' });
export type AppointmentCustomer = z.infer<typeof AppointmentCustomerSchema>;

// ── Customer ─────────────────────────────────────────────────────────

export const CustomerSchema = z
	.object({
		identifier: z.string().describe('STAR customer identifier (server-assigned)'),
		name: NameSchema,
		address: z.array(AddressSchema).optional(),
		contactMethod: z.array(ContactMethodSchema).optional(),
		emailDeclined: z.boolean().optional(),
		phoneDeclined: z.boolean().optional(),
		communication: z.array(CommunicationSchema).optional(),
		preferredDealerId: z
			.string()
			.describe('[Open Auto extension] Not in STAR. Sourced from OEM customer profile.')
			.optional(),
		timezone: z
			.string()
			.describe('[Open Auto extension] Not in STAR. IANA timezone for localized scheduling.')
			.optional(),
	})
	.describe('STAR Service Booking API — Customer. Open Auto extensions noted.')
	.meta({ id: 'Customer' });
export type Customer = z.infer<typeof CustomerSchema>;
