/**
 * @internal
 * Telematics Data Agent — A2A Contracts
 *
 * Request/response schemas for the telematics data agent.
 * These are implementation details of the agent communication protocol,
 * not part of the public domain model.
 */

import { z } from 'zod';
import { TelematicsStatusSchema, VehicleStateSignalSchema } from './types.js';

// ─── checkServiceDue ────────────────────────────────────────────────────────

export const CheckServiceDueRequestSchema = z.object({
	vin: z.string().describe('The Vehicle Identification Number to check'),
});
export type CheckServiceDueRequest = z.infer<typeof CheckServiceDueRequestSchema>;

export const CheckServiceDueResponseSchema = z.object({
	status: TelematicsStatusSchema,
});
export type CheckServiceDueResponse = z.infer<typeof CheckServiceDueResponseSchema>;

// ─── getVehicleStateSignals ─────────────────────────────────────────────────

export const GetVehicleStateSignalsRequestSchema = z.object({
	vin: z.string().describe('The Vehicle Identification Number'),
});
export type GetVehicleStateSignalsRequest = z.infer<typeof GetVehicleStateSignalsRequestSchema>;

export const GetVehicleStateSignalsResponseSchema = z.object({
	signals: z.array(VehicleStateSignalSchema),
});
export type GetVehicleStateSignalsResponse = z.infer<typeof GetVehicleStateSignalsResponseSchema>;
