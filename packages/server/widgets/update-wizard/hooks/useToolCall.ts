/**
 * useToolCall Hooks for Update Wizard
 *
 * Provides tool calling hooks needed for updating appointments:
 * - Get available services
 * - Get time slots (flattened from AppointmentTimeSlots)
 * - Get transport options
 * - Update appointment
 *
 * Uses app.callServerTool() via the MCP Apps SDK. No legacy ChatGPT
 * window.openai fallback — this widget runs against the standalone
 * open-auto-mcp server.
 */

import { useState } from 'react';
import { useMCPAppContext } from '../../shared/hooks/use-mcp-app.js';
import type { Appointment, Service, TimeSlot, TransportOption } from '../types.js';

export interface UseToolCallOptions<T> {
	onSuccess?: (result: T) => void;
	onError?: (error: Error) => void;
}

/**
 * Extract structuredContent from a tool result envelope returned by
 * app.callServerTool. The envelope shape comes from the MCP Apps SDK.
 */
function extractStructuredContent<T>(result: unknown): T | undefined {
	if (typeof result !== 'object' || result === null) return undefined;
	const envelope = result as { isError?: boolean; structuredContent?: unknown };
	if (envelope.isError || !envelope.structuredContent) throw new Error('Invalid tool response');
	return envelope.structuredContent as T;
}

/**
 * Service operations come back flat as { serviceOperations: Service[] }
 * per GetServiceOptionsOutputSchema. The hook exposes a plain Service[].
 */
export interface GetServicesResult {
	services: Service[];
	count?: number;
}

interface RawGetServicesResult {
	serviceOperations?: Service[];
}

export function useGetServices(options?: UseToolCallOptions<GetServicesResult>) {
	const mcp = useMCPAppContext();
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<Error | null>(null);

	const execute = async (args: { dealerId: string; vin: string }): Promise<GetServicesResult | null> => {
		setIsLoading(true);
		setError(null);

		try {
			if (!mcp?.app) throw new Error('MCP app context not available');

			const result = await mcp.app.callServerTool({
				name: 'get_service_operations',
				arguments: args,
			});
			const raw = extractStructuredContent<RawGetServicesResult>(result);
			const operations = raw?.serviceOperations ?? [];
			const flattened: GetServicesResult = {
				services: operations,
				count: operations.length,
			};
			setIsLoading(false);
			options?.onSuccess?.(flattened);
			return flattened;
		} catch (err) {
			const wrapped = err instanceof Error ? err : new Error(String(err));
			setError(wrapped);
			setIsLoading(false);
			options?.onError?.(wrapped);
			return null;
		}
	};

	return { execute, isLoading, error };
}

/**
 * Time slots are returned nested under
 * AppointmentTimeSlots.availableTimeslots.days[].timeslots[].
 * The hook flattens them into a TimeSlot[] of { date, time, isAvailable }.
 */
export interface GetTimeSlotsResult {
	slots: TimeSlot[];
	dateRange: {
		startDate: string;
		endDate: string;
	};
	availableCount?: number;
}

interface RawTimeSlot {
	time: string;
	isOpen: boolean;
}

interface RawDayOfWeek {
	calendarDate: string;
	isOpen: boolean;
	timeslots?: RawTimeSlot[];
}

interface RawSlotsEnvelope {
	availableTimeslots?: { days?: RawDayOfWeek[] };
}

function flattenAvailableTimeslots(envelope: RawSlotsEnvelope): TimeSlot[] {
	const days = envelope.availableTimeslots?.days ?? [];
	const flat: TimeSlot[] = [];
	for (const day of days) {
		if (!day.isOpen) continue;
		const slots = day.timeslots ?? [];
		for (const slot of slots) {
			flat.push({
				date: day.calendarDate,
				time: slot.time,
				isAvailable: slot.isOpen,
			});
		}
	}
	return flat;
}

export function useGetTimeSlots(options?: UseToolCallOptions<GetTimeSlotsResult>) {
	const mcp = useMCPAppContext();
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<Error | null>(null);

	const execute = async (args: {
		dealerId: string;
		startDate: string;
		endDate: string;
	}): Promise<GetTimeSlotsResult | null> => {
		setIsLoading(true);
		setError(null);

		try {
			if (!mcp?.app) throw new Error('MCP app context not available');

			const result = await mcp.app.callServerTool({
				name: 'get_available_time_slots',
				arguments: args,
			});
			const raw = extractStructuredContent<RawSlotsEnvelope>(result);
			if (!raw) throw new Error('Invalid slots response');
			const flattened = flattenAvailableTimeslots(raw);
			const out: GetTimeSlotsResult = {
				slots: flattened,
				dateRange: { startDate: args.startDate, endDate: args.endDate },
				availableCount: flattened.filter((slot) => slot.isAvailable).length,
			};
			setIsLoading(false);
			options?.onSuccess?.(out);
			return out;
		} catch (err) {
			const wrapped = err instanceof Error ? err : new Error(String(err));
			setError(wrapped);
			setIsLoading(false);
			options?.onError?.(wrapped);
			return null;
		}
	};

	return { execute, isLoading, error };
}

/**
 * Transport options come back as { transportationOptions: TransportOption[] }
 * per GetBookingOptionsOutputSchema (STAR field name alignment).
 * get_booking_options requires opCodeIDs (at least one) — the wizard
 * supplies the currently selected appointment's op-code IDs.
 */
export interface GetTransportOptionsResult {
	options: TransportOption[];
	availableCount?: number;
}

interface RawTransportEnvelope {
	transportationOptions?: TransportOption[];
}

export function useGetTransportOptions(options?: UseToolCallOptions<GetTransportOptionsResult>) {
	const mcp = useMCPAppContext();
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<Error | null>(null);

	const execute = async (args: {
		dealerId: string;
		vin?: string;
		opCodeIDs: string[];
	}): Promise<GetTransportOptionsResult | null> => {
		setIsLoading(true);
		setError(null);

		try {
			if (!mcp?.app) throw new Error('MCP app context not available');

			const result = await mcp.app.callServerTool({
				name: 'get_booking_options',
				arguments: {
					dealerId: args.dealerId,
					vin: args.vin,
					opCodeIDs: args.opCodeIDs,
				},
			});
			const raw = extractStructuredContent<RawTransportEnvelope>(result);
			const transportOptions = raw?.transportationOptions ?? [];
			const out: GetTransportOptionsResult = {
				options: transportOptions,
				availableCount: transportOptions.length,
			};
			setIsLoading(false);
			options?.onSuccess?.(out);
			return out;
		} catch (err) {
			const wrapped = err instanceof Error ? err : new Error(String(err));
			setError(wrapped);
			setIsLoading(false);
			options?.onError?.(wrapped);
			return null;
		}
	};

	return { execute, isLoading, error };
}

/**
 * Update appointment. The server tool accepts opCodeID-shaped operations and
 * a Transport object (code + optional name). The hook accepts the wire-level
 * identifiers stored on EditedFields and assembles the payload.
 */
export interface UpdateAppointmentResult {
	success: boolean;
	appointment?: Appointment;
}

export function useUpdateAppointment() {
	const mcp = useMCPAppContext();
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<Error | null>(null);

	const execute = async (args: {
		appointmentId: string;
		dealerId: string;
		updates: {
			appointmentDate?: string;
			appointmentTime?: string;
			serviceOperations?: Array<{ opCodeID: string }>;
			transport?: { code: string; name?: string };
			additionalComments?: string;
		};
	}): Promise<UpdateAppointmentResult | null> => {
		setIsLoading(true);
		setError(null);

		try {
			if (!mcp?.app) throw new Error('MCP app context not available');

			const result = await mcp.app.callServerTool({
				name: 'update_appointment',
				arguments: args,
			});
			const typed = extractStructuredContent<UpdateAppointmentResult>(result);

			setIsLoading(false);
			return typed ?? null;
		} catch (err) {
			const wrapped = err instanceof Error ? err : new Error(String(err));
			setError(wrapped);
			setIsLoading(false);
			return null;
		}
	};

	return { execute, isLoading, error };
}
