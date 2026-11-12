/**
 * @internal
 * Service Scheduling Agent — A2A Contracts
 *
 * Request/response schemas for the service scheduling agent.
 * Aligned with spec v0.5.0 §2.3.
 * These are implementation details of the agent communication protocol,
 * not part of the public domain model.
 */

import { z } from 'zod';
import {
	AdvisorSchema,
	AppointmentSchema,
	AppointmentTimeSlotsSchema,
	AppointmentUpdatesSchema,
	OperationSchema,
	TransportationOptionSchema,
} from './types.js';

// ─── getServices (spec §2.3 get_service_operations — without mileage) ──────

export const GetServicesRequestSchema = z.object({
	dealerId: z.string().describe('The dealer ID to get services for'),
	vin: z.string().optional().describe('Optional VIN for vehicle-specific service filtering'),
});
export type GetServicesRequest = z.infer<typeof GetServicesRequestSchema>;

export const GetServicesResponseSchema = z.object({
	serviceOperations: z.array(OperationSchema),
});
export type GetServicesResponse = z.infer<typeof GetServicesResponseSchema>;

// ─── getServicesByMileage (spec §2.3 get_service_operations — with mileage) ─

export const GetServicesByMileageRequestSchema = z.object({
	dealerId: z.string().describe('The dealer ID'),
	vin: z.string().describe('The vehicle VIN'),
	mileage: z.number().describe('Current vehicle mileage'),
});
export type GetServicesByMileageRequest = z.infer<typeof GetServicesByMileageRequestSchema>;

export const GetServicesByMileageResponseSchema = z.object({
	vehicleMaintenanceInterval: z
		.object({
			intervalMileage: z.number().int().optional(),
			intervalKilometers: z.number().int().optional(),
			intervalMonths: z.number().int().optional(),
		})
		.optional(),
	servicesAtClosestIntervals: z.array(
		z.object({
			intervalMileage: z.number(),
			serviceOperations: z.array(OperationSchema),
		}),
	),
});
export type GetServicesByMileageResponse = z.infer<typeof GetServicesByMileageResponseSchema>;

// ─── getAvailableSlots (spec §2.3 get_available_time_slots) ─────────────────

export const GetAvailableSlotsRequestSchema = z.object({
	dealerId: z.string().describe('The dealer ID'),
	startDate: z.string().describe('Start date (YYYY-MM-DD)'),
	endDate: z.string().describe('End date (YYYY-MM-DD)'),
	opCodeIDs: z.array(z.string()).optional().describe('Service operation IDs to filter availability'),
	advisorId: z.string().optional().describe('Preferred advisor ID'),
	vin: z.string().optional().describe('Vehicle VIN'),
	transportationId: z.string().optional().describe('Transportation option code'),
});
export type GetAvailableSlotsRequest = z.infer<typeof GetAvailableSlotsRequestSchema>;

export const GetAvailableSlotsResponseSchema = z.object({
	dealerId: z.string(),
	availableTimeslots: AppointmentTimeSlotsSchema.shape.availableTimeslots,
});
export type GetAvailableSlotsResponse = z.infer<typeof GetAvailableSlotsResponseSchema>;

// ─── getAdvisors ────────────────────────────────────────────────────────────

export const GetAdvisorsRequestSchema = z.object({
	dealerId: z.string().describe('The dealer ID'),
});
export type GetAdvisorsRequest = z.infer<typeof GetAdvisorsRequestSchema>;

export const GetAdvisorsResponseSchema = z.object({
	advisors: z.array(AdvisorSchema),
});
export type GetAdvisorsResponse = z.infer<typeof GetAdvisorsResponseSchema>;

// ─── getTransportOptions ────────────────────────────────────────────────────

export const GetTransportOptionsRequestSchema = z.object({
	dealerId: z.string().describe('The dealer ID'),
});
export type GetTransportOptionsRequest = z.infer<typeof GetTransportOptionsRequestSchema>;

export const GetTransportOptionsResponseSchema = z.object({
	options: z.array(TransportationOptionSchema),
});
export type GetTransportOptionsResponse = z.infer<typeof GetTransportOptionsResponseSchema>;

// ─── getAppointments (spec §2.3 get_appointments) ───────────────────────────

export const GetAppointmentsRequestSchema = z.object({
	appointmentId: z.string().optional().describe('Specific appointment ID'),
	dealerId: z.string().optional().describe('The dealer ID'),
	vin: z.string().optional().describe('Vehicle VIN'),
	startDate: z.string().optional().describe('Start date (YYYY-MM-DD)'),
	endDate: z.string().optional().describe('End date (YYYY-MM-DD)'),
});
export type GetAppointmentsRequest = z.infer<typeof GetAppointmentsRequestSchema>;

export const GetAppointmentsResponseSchema = z.object({
	appointments: z.array(AppointmentSchema),
});
export type GetAppointmentsResponse = z.infer<typeof GetAppointmentsResponseSchema>;

// ─── getServiceEstimate ─────────────────────────────────────────────────────

export const GetServiceEstimateRequestSchema = z.object({
	dealerId: z.string().describe('The dealer ID'),
	serviceIds: z.array(z.string()).describe('Service IDs to estimate'),
	vin: z.string().optional().describe('Optional VIN for vehicle-specific pricing'),
});
export type GetServiceEstimateRequest = z.infer<typeof GetServiceEstimateRequestSchema>;

export const ServiceEstimateLineSchema = z.object({
	serviceId: z.string(),
	description: z.string(),
	price: z.number(),
	laborHours: z.number(),
});
export type ServiceEstimateLine = z.infer<typeof ServiceEstimateLineSchema>;

export const GetServiceEstimateResponseSchema = z.object({
	lines: z.array(ServiceEstimateLineSchema),
	totalPrice: z.number(),
	totalLaborHours: z.number(),
	currency: z.string(),
});
export type GetServiceEstimateResponse = z.infer<typeof GetServiceEstimateResponseSchema>;

// ─── bookAppointment (WRITE) ────────────────────────────────────────────────

export const BookAppointmentRequestSchema = z.object({
	dealerId: z.string().describe('The dealer ID (5 chars)'),
	appointmentDate: z.string().describe('Appointment date (YYYY-MM-DD)'),
	appointmentTime: z.string().describe('Appointment time (HH:mm)'),
	additionalComments: z.string().optional().describe('Customer comments'),
	customer: z.object({
		identifier: z
			.string()
			.describe(
				'[Open Auto extension] Customer identifier. Required because createAppointment() maps this to Appointment.customer (typed as CustomerSchema), which requires identifier. STAR treats it as server-assigned on booking requests; widget sources it from _meta.',
			),
		name: z.object({
			firstName: z.string(),
			lastName: z.string(),
		}),
		contactMethods: z
			.array(
				z.object({
					type: z.enum(['phone', 'email', 'sms', 'other']),
					value: z.string(),
					use: z.enum(['home', 'work', 'mobile', 'other']).optional(),
				}),
			)
			.optional(),
	}),
	vehicle: z.object({
		vin: z.string(),
		year: z.string().optional(),
		make: z.string().optional(),
		modelName: z.string().optional(),
		odometer: z
			.object({
				value: z.number(),
				uom: z.enum(['mi', 'km']).optional(),
			})
			.optional(),
	}),
	serviceOperations: z.array(OperationSchema).describe('Service operations to book'),
	transport: z
		.object({
			code: z.string(),
			name: z.string().optional(),
			comments: z.string().optional(),
		})
		.optional(),
	advisor: AdvisorSchema.optional(),
});
export type BookAppointmentRequest = z.infer<typeof BookAppointmentRequestSchema>;

export const BookAppointmentResponseSchema = z.object({
	appointment: AppointmentSchema,
});
export type BookAppointmentResponse = z.infer<typeof BookAppointmentResponseSchema>;

// ─── updateAppointment (WRITE) ──────────────────────────────────────────────

export const UpdateAppointmentRequestSchema = z.object({
	appointmentId: z.string().describe('The appointment ID to update'),
	dealerId: z.string().describe('The dealer ID'),
	updates: AppointmentUpdatesSchema.describe('Fields to update (only provided fields are changed)'),
});
export type UpdateAppointmentRequest = z.infer<typeof UpdateAppointmentRequestSchema>;

export const UpdateAppointmentResponseSchema = z.object({
	appointment: AppointmentSchema,
});
export type UpdateAppointmentResponse = z.infer<typeof UpdateAppointmentResponseSchema>;

// ─── cancelAppointment (WRITE) ──────────────────────────────────────────────

export const CancelAppointmentRequestSchema = z.object({
	appointmentId: z.string().describe('The appointment ID to cancel'),
	dealerId: z.string().describe('The dealer ID'),
});
export type CancelAppointmentRequest = z.infer<typeof CancelAppointmentRequestSchema>;

export const CancelAppointmentResponseSchema = z.object({
	success: z.boolean(),
});
export type CancelAppointmentResponse = z.infer<typeof CancelAppointmentResponseSchema>;
