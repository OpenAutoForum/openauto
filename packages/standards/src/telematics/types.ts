/**
 * Open Auto Standard — Telematics Bounded Context (Domain Types)
 *
 * Vehicle state signals and telematics status types. Signal types are inspired
 * by COVESA Vehicle Signal Specification (VSS) v6.0 categories but use
 * simplified kebab-case identifiers.
 */

import { z } from 'zod';

// ── VehicleStateSignalType ───────────────────────────────────────────

/**
 * Vehicle state signal types reported by the telematics platform.
 *
 * These represent raw vehicle conditions — NOT dealer service catalog entries.
 * Mapping signals to dealer services is the orchestrator LLM's responsibility,
 * combining telematics signals with the scheduling agent's service catalog.
 *
 * Signal types are inspired by COVESA Vehicle Signal Specification (VSS) v6.0
 * categories but use simplified kebab-case identifiers appropriate for an
 * inter-agent A2A contract. VSS path references are documented inline.
 */
export const VehicleStateSignalTypeSchema = z
	.enum([
		// Oil & Fluids — VSS: Vehicle.Powertrain.CombustionEngine.EngineOil.*
		'oil-life-low', // EngineOil.LifeRemaining below threshold
		'oil-level-low', // EngineOil.Level at LOW or CRITICALLY_LOW
		'brake-fluid-low', // Chassis.Axle.RowN.Wheel.X.Brake.FluidLevel / IsFluidLevelLow

		// Brake System — VSS: Vehicle.Chassis.Axle.RowN.Wheel.X.Brake.*
		'brake-pad-wear', // Brake.PadWear above threshold or Brake.IsBrakesWorn

		// Tire Pressure (TPMS) — VSS: Vehicle.Chassis.Axle.RowN.Wheel.X.Tire.*
		'tire-pressure-low', // Tire.IsPressureLow

		// Battery — VSS: Vehicle.LowVoltageBattery.* / Vehicle.Powertrain.TractionBattery.*
		'battery-voltage-low', // LowVoltageBattery.CurrentVoltage below threshold (12V system)
		'hv-battery-health-low', // TractionBattery.StateOfHealth below threshold (EV/hybrid)

		// Service Intervals — VSS: Vehicle.Service.*
		'mileage-interval-due', // Service.DistanceToService at or below threshold
		'time-interval-due', // Service.TimeToService at or below threshold

		// Filters — Not in VSS; OEM/mileage-interval based
		'engine-air-filter-due', // Mileage-interval based replacement
		'cabin-air-filter-due', // Mileage-interval based replacement

		// Diagnostics — OBD-II Services 03/07/0A, SAE J2012 DTC format
		'dtc-active', // Active diagnostic trouble code(s) present
		'dtc-pending', // Pending DTC(s) from current/last drive cycle
	])
	.describe(
		'[Open Auto type] Vehicle state signal types inspired by COVESA VSS v6.0. Simplified kebab-case identifiers.',
	)
	.meta({ id: 'VehicleStateSignalType' });
export type VehicleStateSignalType = z.infer<typeof VehicleStateSignalTypeSchema>;

// ── VehicleStateSignal ───────────────────────────────────────────────

/**
 * A single vehicle state signal from the telematics platform.
 *
 * Reports the vehicle's current condition — not what service to perform.
 * The orchestrator LLM maps these signals to the scheduling agent's service
 * catalog conversationally.
 */
export const VehicleStateSignalSchema = z
	.object({
		/** The type of vehicle condition being reported. */
		signal: VehicleStateSignalTypeSchema,

		/** How urgent this condition is. */
		severity: z.enum(['critical', 'warning', 'info']),

		/**
		 * Current sensor reading or computed value.
		 * Format varies by signal type:
		 *   - Percentages: "5%", "82%"
		 *   - Distances: "32,450 mi", "500 km"
		 *   - Pressures: "28 PSI", "193 kPa"
		 *   - Voltages: "11.8 V"
		 *   - DTC codes: "P0301" (SAE J2012 format)
		 *   - Enums: "LOW", "CRITICALLY_LOW"
		 */
		currentValue: z.string(),

		/**
		 * The threshold that triggered this signal, if applicable.
		 * Same format convention as currentValue.
		 * Examples: "15%", "35 PSI", "12.4 V"
		 */
		threshold: z.string().optional(),

		/**
		 * Human-readable description of the condition.
		 * Should be factual and free of service recommendations.
		 * Examples:
		 *   - "Oil life at 5%, below 15% threshold"
		 *   - "Left front tire pressure at 28 PSI, below 32 PSI minimum"
		 *   - "Active DTC P0301: Cylinder 1 misfire detected"
		 */
		description: z.string(),
	})
	.describe(
		'[Open Auto type] Single vehicle state signal from the telematics platform. Reports conditions, not service recommendations.',
	)
	.meta({ id: 'VehicleStateSignal' });
export type VehicleStateSignal = z.infer<typeof VehicleStateSignalSchema>;

// ── TelematicsAlert ──────────────────────────────────────────────────

export const TelematicsAlertSchema = z
	.object({
		/** Alert code — OEM-specific identifier (e.g., "MAINT-DUE", "TPMS-WARN"). */
		code: z.string(),
		severity: z.enum(['info', 'warning', 'critical']),
		/** Human-readable alert summary. */
		message: z.string(),
		/** Vehicle state signals that triggered this alert. */
		vehicleStateSignals: z.array(VehicleStateSignalSchema),
	})
	.describe('[Open Auto type] Telematics alert grouping related vehicle state signals.')
	.meta({ id: 'TelematicsAlert' });
export type TelematicsAlert = z.infer<typeof TelematicsAlertSchema>;

// ── TelematicsStatus ─────────────────────────────────────────────────

export const TelematicsStatusSchema = z
	.object({
		vin: z.string(),
		serviceDue: z.boolean(),
		nextServiceMileage: z.number(),
		nextServiceDate: z.string(),
		currentMileage: z.number(),
		lastServiceDate: z.string().nullable(),
		lastServiceMileage: z.number().nullable(),
		alerts: z.array(TelematicsAlertSchema),
	})
	.describe('[Open Auto type] Overall telematics status for a vehicle including service due state and alerts.')
	.meta({ id: 'TelematicsStatus' });
export type TelematicsStatus = z.infer<typeof TelematicsStatusSchema>;
