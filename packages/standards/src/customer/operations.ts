/**
 * Customer — Operation Contracts
 *
 * Input and output envelope schemas for customer tool operations
 * as defined by the current customer MCP operation surface.
 *
 * These are transport-agnostic operation contracts — they define
 * what goes in and what comes out, independent of MCP, REST, or
 * any other protocol.
 *
 * @internal — no .meta({ id }) needed per AGENTS.md
 */

import { z } from 'zod';
import {
	AddressSchema,
	CommunicationSchema,
	ContactMethodSchema,
	ConversationLocaleSchema,
	MetricValueSchema,
	NameSchema,
} from '../shared/index.js';
import { CustomerVehicleSchema } from './types.js';

// ── get_customer_profile ─────────────────────────────────────────────

export const GetCustomerProfileOutputSchema = z.object({
	customerKey: z.string(),
	name: NameSchema,
	contactMethods: z.array(ContactMethodSchema).optional(),
	address: AddressSchema.optional(),
	preferredDealerId: z.string().optional(),
	communication: z.array(CommunicationSchema).optional(),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type GetCustomerProfileOutput = z.infer<typeof GetCustomerProfileOutputSchema>;

// ── get_customer_vehicles ────────────────────────────────────────────

export const ListCustomerVehiclesInputSchema = z
	.object({
		conversationLocale: ConversationLocaleSchema,
	})
	.strict();

export const ListCustomerVehiclesOutputSchema = z.object({
	conversationLocale: ConversationLocaleSchema,
	vehicles: z.array(CustomerVehicleSchema),
	count: z.number().int(),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type ListCustomerVehiclesOutput = z.infer<typeof ListCustomerVehiclesOutputSchema>;

// ── get_vehicle_details ──────────────────────────────────────────────

export const GetVehicleInputSchema = z
	.object({
		vehicleKey: z.string().describe('Unique vehicle identifier'),
	})
	.strict();

export type GetVehicleInput = z.infer<typeof GetVehicleInputSchema>;

export const GetVehicleOutputSchema = z.object({
	vehicleKey: z.string(),
	vin: z.string(),
	make: z.string(),
	model: z.string(),
	modelYear: z.string(),
	trim: z.string().optional(),
	odometer: MetricValueSchema.optional(),
	stockImage: z.string().url().optional(),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type GetVehicleOutput = z.infer<typeof GetVehicleOutputSchema>;
