/**
 * Open Auto Standard — Service Scheduling Bounded Context (Domain Types)
 *
 * Scheduling types from spec §3.1. STAR Service Booking API naming applied.
 * System *Id fields are optional in consumer context.
 */

import { z } from 'zod';
import { CustomerSchema } from '../customer/index.js';
import { DealerSchema } from '../dealer/index.js';
import {
	AddressSchema,
	DayOfWeekTypeSchema,
	OdometerUnitSchema,
	PriceSchema,
	ReminderPreferenceSchema,
} from '../shared/index.js';

export type { DayOfWeekType } from '../shared/index.js';
// Re-export DayOfWeekTypeSchema so scheduling-agent consumers get it from this sub-path
export { DayOfWeekTypeSchema } from '../shared/index.js';

// ── Discount ─────────────────────────────────────────────────────────

export const DiscountSchema = z
	.object({
		code: z.string(),
		description: z.string().optional(),
		price: z.number().optional(),
	})
	.describe('STAR Service Booking API — Discount')
	.meta({ id: 'Discount' });
export type Discount = z.infer<typeof DiscountSchema>;

// ── Operation ────────────────────────────────────────────────────────

export const OperationSchema = z
	.object({
		opCodeID: z.string().describe('Service operation code ID, e.g. "SVC-001"'),
		opCodeDescription: z.string().optional(),
		customerComments: z.string().optional(),
		serviceOperationsDescription: z.string().optional(),
		package: z.string().optional(),
		maintenance: z.boolean().optional(),
		validation: z.boolean().optional(),
		price: z.number().describe('Bare number per STAR service spec').optional(),
		laborHours: z.number().optional(),
		discounts: z.array(DiscountSchema).optional(),
	})
	.describe('STAR Service Booking API — Operation')
	.meta({ id: 'Operation' });
export type Operation = z.infer<typeof OperationSchema>;

// ── Advisor ──────────────────────────────────────────────────────────

export const AdvisorSchema = z
	.object({
		advisorId: z.string(),
		name: z.string().optional(),
		jobTitle: z.string().optional(),
		email: z.string().email().optional(),
		imageUrl: z.string().url().optional(),
	})
	.describe('STAR Service Booking API — Advisor')
	.meta({ id: 'Advisor' });
export type Advisor = z.infer<typeof AdvisorSchema>;

// ── TransportationOption ─────────────────────────────────────────────

export const TransportationOptionSchema = z
	.object({
		code: z.string(),
		name: z.string(),
		isValet: z.boolean().optional(),
		isLoanerAvailable: z.boolean().optional(),
		enabled: z.boolean().optional(),
		comments: z.string().optional(),
	})
	.describe('STAR Service Booking API — TransportationOption')
	.meta({ id: 'TransportationOption' });
export type TransportationOption = z.infer<typeof TransportationOptionSchema>;

// ── HoursOfOperation ─────────────────────────────────────────────────

export const HoursOfOperationSchema = z
	.object({
		availabilityStartTime: z.string().optional(),
		availabilityEndTime: z.string().optional(),
	})
	.describe('STAR Service Booking API — HoursOfOperation')
	.meta({ id: 'HoursOfOperation' });
export type HoursOfOperation = z.infer<typeof HoursOfOperationSchema>;

// ── TimeSlot ─────────────────────────────────────────────────────────

export const TimeSlotSchema = z
	.object({
		time: z.string(),
		isOpen: z.boolean(),
	})
	.describe('STAR Service Booking API — TimeSlot')
	.meta({ id: 'TimeSlot' });
export type TimeSlot = z.infer<typeof TimeSlotSchema>;

// ── DayOfWeek ────────────────────────────────────────────────────────

export const DayOfWeekSchema = z
	.object({
		calendarDate: z.string(),
		dayOfWeek: DayOfWeekTypeSchema,
		isOpen: z.boolean(),
		isToday: z.boolean().optional(),
		hoursOfOperation: HoursOfOperationSchema.optional(),
		timeslots: z.array(TimeSlotSchema).optional(),
	})
	.describe('STAR Service Booking API — DayOfWeek')
	.meta({ id: 'DayOfWeek' });
export type DayOfWeek = z.infer<typeof DayOfWeekSchema>;

// ── AppointmentTimeSlots ─────────────────────────────────────────────

export const AppointmentTimeSlotsSchema = z
	.object({
		dealerDetails: DealerSchema.optional(),
		availableTimeslots: z.object({
			days: z.array(DayOfWeekSchema),
		}),
	})
	.describe('STAR Service Booking API — AppointmentTimeSlots response')
	.meta({ id: 'AppointmentTimeSlots' });
export type AppointmentTimeSlots = z.infer<typeof AppointmentTimeSlotsSchema>;

// ── Transport ────────────────────────────────────────────────────────

export const TransportSchema = z
	.object({
		code: z.string(),
		name: z.string().optional(),
		comments: z.string().optional(),
		preferences: z
			.object({
				isValetRequired: z.boolean().optional(),
				isLoanerRequired: z.boolean().optional(),
				isPickupRequired: z.boolean().optional(),
				isDropoffRequired: z.boolean().optional(),
				reminders: ReminderPreferenceSchema.optional(),
			})
			.optional(),
	})
	.describe('STAR Service Booking API — Transport (used in AppointmentRequest)')
	.meta({ id: 'Transport' });
export type Transport = z.infer<typeof TransportSchema>;

// ── Appointment ──────────────────────────────────────────────────────

export const AppointmentSchema = z
	.object({
		appointmentId: z.string(),
		dealerId: z.string(),
		dealerName: z
			.string()
			.describe('[Open Auto extension] Resolved from dealer data. Not in STAR appointment response.')
			.optional(),
		appointmentDate: z.string(),
		appointmentTime: z.string(),
		appointmentTimezone: z.string().optional(),
		vin: z
			.string()
			.describe('[Open Auto simplification] STAR nests as vehicle: Vehicle. Flattened for consumer context.'),
		customer: CustomerSchema.optional(),
		serviceOperations: z.array(OperationSchema).optional(),
		transport: TransportSchema.optional(),
		advisor: AdvisorSchema.optional(),
		pickUpAddress: AddressSchema.optional(),
		dropOffAddress: AddressSchema.optional(),
		additionalComments: z.string().optional(),
		estimatedTotal: PriceSchema.describe(
			'[Open Auto extension] Computed from service operation prices. Not in STAR appointment response.',
		).optional(),
		estimatedDuration: z
			.object({
				hours: z.number(),
				displayText: z.string().optional(),
			})
			.describe('[Open Auto extension] Computed from service operation labor hours. Not in STAR appointment response.')
			.optional(),
		status: z
			.enum(['SCHEDULED', 'CANCELLED'])
			.describe('[Open Auto extension] Appointment lifecycle status. Not in STAR appointment response.')
			.optional(),
		confirmationNumber: z
			.string()
			.describe(
				'[Open Auto extension] Human-readable confirmation code (CONF-{uuid}). Not in STAR appointment response.',
			)
			.optional(),
	})
	.describe(
		'STAR Service Booking API — Appointment response. Open Auto extensions noted. Note: STAR nests vehicle as Vehicle object; simplified to vin string for consumer context.',
	)
	.meta({ id: 'Appointment' });
export type Appointment = z.infer<typeof AppointmentSchema>;

// ── AppointmentUpdates ───────────────────────────────────────────────

export const AppointmentUpdatesSchema = z
	.object({
		appointmentDate: z.string().optional(),
		appointmentTime: z.string().optional(),
		serviceOperations: z.array(OperationSchema).optional(),
		transport: TransportSchema.optional(),
		advisor: AdvisorSchema.optional(),
		additionalComments: z.string().optional(),
	})
	.describe('[Open Auto type] Partial update payload for an existing appointment.')
	.meta({ id: 'AppointmentUpdates' });
export type AppointmentUpdates = z.infer<typeof AppointmentUpdatesSchema>;

// ── AppointmentVehicle ───────────────────────────────────────────────

export const AppointmentVehicleSchema = z
	.object({
		vin: z.string().min(17).max(17),
		year: z.string().optional(),
		make: z.string().optional(),
		modelName: z.string().optional(),
		odometer: z
			.object({
				value: z.number().int(),
				uom: OdometerUnitSchema,
			})
			.optional(),
	})
	.describe('[Open Auto type] Input variant of Vehicle for appointment requests. Simplified from STAR Vehicle.')
	.meta({ id: 'AppointmentVehicle' });
export type AppointmentVehicle = z.infer<typeof AppointmentVehicleSchema>;
