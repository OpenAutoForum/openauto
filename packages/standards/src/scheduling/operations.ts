/**
 * Service Scheduling — Operation Contracts
 *
 * Input and output envelope schemas for scheduling tool operations
 * as defined by the current scheduling MCP operation surface.
 *
 * These are transport-agnostic operation contracts — they define
 * what goes in and what comes out, independent of MCP, REST, or
 * any other protocol.
 *
 * @internal — no .meta({ id }) needed per AGENTS.md
 * NOTE: Input schemas use .describe() because they are consumed
 * by an LLM (ChatGPT) as MCP tool schemas. Descriptions improve conformance.
 */

import { z } from 'zod';
import { OdometerUnitSchema } from '../shared/index.js';
import { ConversationLocaleSchema } from '../shared/primitives.js';
import {
	BookAppointmentRequestSchema,
	CancelAppointmentRequestSchema,
	CancelAppointmentResponseSchema,
	UpdateAppointmentRequestSchema,
} from './contracts.js';
import {
	AdvisorSchema,
	AppointmentSchema,
	AppointmentTimeSlotsSchema,
	OperationSchema,
	TransportationOptionSchema,
} from './types.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// ── get_available_time_slots ──────────────────────────────────────────

export const GetAvailableSlotsInputSchema = z
	.object({
		dealerId: z.string().describe('The dealer ID'),
		startDate: z.string().regex(DATE_RE, 'Must be YYYY-MM-DD').describe('Start date (YYYY-MM-DD)'),
		endDate: z.string().regex(DATE_RE, 'Must be YYYY-MM-DD').describe('End date (YYYY-MM-DD)'),
		opCodeIDs: z.array(z.string()).optional().describe('Service operation codes'),
		advisorId: z.string().optional().describe('Advisor ID'),
		vin: z.string().optional().describe('Vehicle VIN'),
		transportationId: z.string().optional().describe('Transportation option code'),
	})
	.strict()
	.refine((v) => v.startDate <= v.endDate, {
		message: 'endDate must be on or after startDate',
		path: ['endDate'],
	});

export type GetAvailableSlotsInput = z.infer<typeof GetAvailableSlotsInputSchema>;

export const GetAvailableSlotsOutputSchema = z.object({
	dealerId: z.string(),
	availableTimeslots: AppointmentTimeSlotsSchema.shape.availableTimeslots,
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type GetAvailableSlotsOutput = z.infer<typeof GetAvailableSlotsOutputSchema>;

// ── start_booking ─────────────────────────────────────────────────────

export const StartBookingInputSchema = z
	.object({
		conversationLocale: ConversationLocaleSchema,
		vehicleContext: z
			.object({
				vin: z.string().trim().min(1).optional(),
				make: z.string().trim().min(1).optional(),
				modelName: z.string().trim().min(1).optional(),
				year: z.number().int().optional(),
			})
			.strict()
			.optional()
			.describe(
				'[Open Auto extension] Vehicle explicitly identified in the conversation, including an accepted offer to schedule it. Supply only known details; never infer a VIN or choose a default vehicle. The server selects only a unique matching vehicle owned by the authenticated customer.',
			),
	})
	.strict();

export type StartBookingInput = z.infer<typeof StartBookingInputSchema>;

export const StartBookingOutputSchema = z.object({
	conversationLocale: ConversationLocaleSchema,
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type StartBookingOutput = z.infer<typeof StartBookingOutputSchema>;

// ── get_appointments ───────────────────────────────────────────────────
//
// Two valid modes — dealerId is required provider context in both:
//   1. appointmentId + dealerId  → single appointment lookup
//   2. vin + dealerId (+ optional startDate/endDate) → list lookup

export const GetAppointmentsInputSchema = z
	.object({
		dealerId: z.string().describe('The dealer ID'),
		appointmentId: z.string().optional().describe('Specific appointment ID'),
		vin: z.string().optional().describe('Vehicle VIN'),
		startDate: z.string().regex(DATE_RE, 'Must be YYYY-MM-DD').optional().describe('Start date (YYYY-MM-DD)'),
		endDate: z.string().regex(DATE_RE, 'Must be YYYY-MM-DD').optional().describe('End date (YYYY-MM-DD)'),
	})
	.strict()
	.superRefine((v, ctx) => {
		if (!v.appointmentId && !v.vin) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: 'Provide appointmentId or vin',
			});
		}
		if (v.startDate && v.endDate && v.startDate > v.endDate) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: 'endDate must be on or after startDate',
				path: ['endDate'],
			});
		}
	});

export type GetAppointmentsInput = z.infer<typeof GetAppointmentsInputSchema>;

export const GetAppointmentsOutputSchema = z.object({
	appointments: z.array(AppointmentSchema),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type GetAppointmentsOutput = z.infer<typeof GetAppointmentsOutputSchema>;

// ── start_cancellation ───────────────────────────────────────────────

export const StartCancellationInputSchema = z.object({ conversationLocale: ConversationLocaleSchema }).strict();

export type StartCancellationInput = z.infer<typeof StartCancellationInputSchema>;

export const StartCancellationOutputSchema = z.object({
	conversationLocale: ConversationLocaleSchema,
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type StartCancellationOutput = z.infer<typeof StartCancellationOutputSchema>;

// ── cancel_appointment ───────────────────────────────────────────────

export const CancelAppointmentInputSchema = CancelAppointmentRequestSchema.strict();

export type CancelAppointmentInput = z.infer<typeof CancelAppointmentInputSchema>;

export const CancelAppointmentOutputSchema = CancelAppointmentResponseSchema.extend({
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type CancelAppointmentOutput = z.infer<typeof CancelAppointmentOutputSchema>;

// ── get_service_operations ───────────────────────────────────────────

export const GetServiceOptionsInputSchema = z
	.object({
		conversationLocale: ConversationLocaleSchema,
		dealerId: z.string().min(5).max(5).describe('5-digit STAR dealer identifier'),
		vin: z.string().min(17).max(17).describe('Vehicle VIN'),
		mileage: z
			.number()
			.int()
			.min(0)
			.max(200000)
			.optional()
			.describe('Current odometer reading in mileageUnit — when provided, returns interval-based recommendations'),
		mileageUnit: OdometerUnitSchema.default('mi')
			.optional()
			.describe('Unit of the mileage input: mi or km. Omitted values retain the legacy miles interpretation.'),
		includePackages: z.boolean().optional().describe('Include service packages (default false)'),
	})
	.strict();

export type GetServiceOptionsInput = z.infer<typeof GetServiceOptionsInputSchema>;

export const GetServiceOptionsBaseOutputSchema = z.object({
	conversationLocale: ConversationLocaleSchema,
	serviceOperations: z.array(OperationSchema),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type GetServiceOptionsBaseOutput = z.infer<typeof GetServiceOptionsBaseOutputSchema>;

export const GetServiceOptionsByMileageOutputSchema = z.object({
	conversationLocale: ConversationLocaleSchema,
	vehicleMaintenanceInterval: z.object({
		intervalMileage: z.number().optional().describe('Maintenance interval in miles, never kilometers.'),
		intervalKilometers: z.number().optional().describe('Explicit maintenance interval in kilometers.'),
		intervalMonths: z.number().int().optional(),
	}),
	servicesAtClosestIntervals: z.array(
		z.object({
			intervalMileage: z
				.number()
				.describe('Interval odometer reading in miles; convert kilometer-based intervals to miles here.'),
			intervalKilometers: z.number().optional().describe('Optional explicit interval odometer reading in kilometers.'),
			serviceOperations: z.array(OperationSchema),
		}),
	),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type GetServiceOptionsByMileageOutput = z.infer<typeof GetServiceOptionsByMileageOutputSchema>;

/** Output schema for tool registration — variant fields optional. */
export const GetServiceOptionsOutputSchema = z.object({
	conversationLocale: ConversationLocaleSchema,
	serviceOperations: GetServiceOptionsBaseOutputSchema.shape.serviceOperations.optional(),
	vehicleMaintenanceInterval: GetServiceOptionsByMileageOutputSchema.shape.vehicleMaintenanceInterval.optional(),
	servicesAtClosestIntervals: GetServiceOptionsByMileageOutputSchema.shape.servicesAtClosestIntervals.optional(),
	SYSTEM_CONSTRAINT: GetServiceOptionsBaseOutputSchema.shape.SYSTEM_CONSTRAINT,
});

export type GetServiceOptionsOutput = z.infer<typeof GetServiceOptionsOutputSchema>;

// ── get_booking_options ──────────────────────────────────────────────

export const GetBookingOptionsInputSchema = z
	.object({
		dealerId: z.string().min(5).max(5).describe('5-digit STAR dealer identifier'),
		opCodeIDs: z.array(z.string()).min(1).describe('Selected service operation codes'),
		vin: z.string().min(17).max(17).optional().describe('Vehicle VIN'),
	})
	.strict();

export type GetBookingOptionsInput = z.infer<typeof GetBookingOptionsInputSchema>;

export const GetBookingOptionsOutputSchema = z.object({
	advisors: z.array(AdvisorSchema),
	transportationOptions: z.array(TransportationOptionSchema),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type GetBookingOptionsOutput = z.infer<typeof GetBookingOptionsOutputSchema>;

// ── book_appointment ─────────────────────────────────────────────────

export const BookAppointmentInputSchema = BookAppointmentRequestSchema.strict();

export type BookAppointmentInput = z.infer<typeof BookAppointmentInputSchema>;

export const BookAppointmentOutputSchema = z.object({
	appointment: AppointmentSchema,
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type BookAppointmentOutput = z.infer<typeof BookAppointmentOutputSchema>;
// ── start_update ───────────────────────────────────────────

export const StartUpdateWizardInputSchema = z.object({ conversationLocale: ConversationLocaleSchema }).strict();

export type StartUpdateWizardInput = z.infer<typeof StartUpdateWizardInputSchema>;

export const StartUpdateWizardOutputSchema = z.object({
	conversationLocale: ConversationLocaleSchema,
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type StartUpdateWizardOutput = z.infer<typeof StartUpdateWizardOutputSchema>;

// ── update_appointment ────────────────────────────────────

export const UpdateAppointmentInputSchema = UpdateAppointmentRequestSchema.extend({
	appointmentId: z.string().describe('The appointment ID to update'),
});

export type UpdateAppointmentInput = z.infer<typeof UpdateAppointmentInputSchema>;

export const UpdateAppointmentOutputSchema = z.object({
	success: z.boolean(),
	appointment: AppointmentSchema.optional(),
	SYSTEM_CONSTRAINT: z.record(z.string(), z.unknown()).optional(),
});

export type UpdateAppointmentOutput = z.infer<typeof UpdateAppointmentOutputSchema>;
