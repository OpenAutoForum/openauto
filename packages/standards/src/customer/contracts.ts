/**
 * @internal
 * Customer Data Agent — A2A Contracts
 *
 * Request/response schemas for the customer data agent.
 * Covers customer identity (get_profile) and vehicle ownership tools
 * (get_vehicle_details, get_customer_vehicles) in the customer operation contracts.
 *
 * Vehicle ownership schemas live here (not in vehicle/contracts.ts) because
 * ownership is a customer-relationship concern, not a catalog/inventory concern.
 * Auth: oauth2 scope "vehicles" — same as get_customer_profile.
 */

import { z } from 'zod';
import {
	AddressSchema,
	CommunicationSchema,
	ContactMethodSchema,
	MetricValueSchema,
	NameSchema,
} from '../shared/index.js';
import { CustomerVehicleSchema } from './types.js';

// ─── getCustomer (request unchanged — orchestrator passes customerId) ───────

export const GetCustomerRequestSchema = z.object({
	customerId: z.string().describe('The customer ID to look up'),
});
export type GetCustomerRequest = z.infer<typeof GetCustomerRequestSchema>;

// ─── GetCustomerProfileResponse (spec §2.1 get_customer_profile structuredContent)

export const GetCustomerProfileResponseSchema = z.object({
	customerKey: z.string(),
	name: NameSchema,
	contactMethods: z.array(ContactMethodSchema).optional(),
	address: AddressSchema.optional(),
	preferredDealerId: z.string().optional(),
	communication: z.array(CommunicationSchema).optional(),
});
export type GetCustomerProfileResponse = z.infer<typeof GetCustomerProfileResponseSchema>;

// ─── listCustomerVehicles (spec §2.1 get_customer_vehicles) ─────────────────

export const ListCustomerVehiclesRequestSchema = z.object({
	customerId: z.string().describe('The customer ID whose vehicles to retrieve'),
});
export type ListCustomerVehiclesRequest = z.infer<typeof ListCustomerVehiclesRequestSchema>;

export const ListCustomerVehiclesResponseSchema = z.object({
	vehicles: z.array(CustomerVehicleSchema),
	count: z.number().int(),
});
export type ListCustomerVehiclesResponse = z.infer<typeof ListCustomerVehiclesResponseSchema>;

// ─── getVehicle (spec §2.1 get_vehicle_details) ──────────────────────────────

export const GetVehicleRequestSchema = z.object({
	vehicleKey: z.string().describe('The vehicle key to look up'),
});
export type GetVehicleRequest = z.infer<typeof GetVehicleRequestSchema>;

export const GetVehicleResponseSchema = z.object({
	vehicleKey: z.string(),
	vin: z.string(),
	make: z.string(),
	model: z.string(),
	modelYear: z.string(),
	trim: z.string().optional(),
	color: z.string().optional(),
	odometer: MetricValueSchema.optional(),
	stockImage: z.string().url().optional(),
});
export type GetVehicleResponse = z.infer<typeof GetVehicleResponseSchema>;
