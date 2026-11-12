/**
 * useToolCall Hook
 *
 * Generic hook for calling MCP tools from the booking wizard widget.
 * Uses app.callServerTool() from the MCP Apps context exclusively —
 * no legacy window.openai fallback.
 */

import { useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { useMCPAppContext } from '../../shared/hooks/use-mcp-app.js';
import { getMarket } from '../../shared/utils/formatters.js';
import type { Dealer, Service } from '../types.js';

export interface UseToolCallOptions<T> {
	onSuccess?: (result: T) => void;
	onError?: (error: Error) => void;
	retryCount?: number;
	retryDelay?: number;
}

export interface UseToolCallReturn<T> {
	execute: (args: Record<string, unknown>) => Promise<T | null>;
	isLoading: boolean;
	error: Error | null;
	data: T | null;
	retry: () => Promise<T | null>;
	reset: () => void;
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export function useToolCall<T = unknown>(toolName: string, options: UseToolCallOptions<T> = {}): UseToolCallReturn<T> {
	const mcp = useMCPAppContext();
	const intl = useIntl();
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<Error | null>(null);
	const [data, setData] = useState<T | null>(null);
	const lastArgsRef = useRef<Record<string, unknown> | null>(null);

	const execute = async (args: Record<string, unknown>): Promise<T | null> => {
		lastArgsRef.current = args;
		setIsLoading(true);
		setError(null);

		let lastError: Error | null = null;
		const maxRetries = options.retryCount ?? 2;

		for (let attempt = 0; attempt <= maxRetries; attempt++) {
			try {
				if (!mcp?.app) {
					throw new Error('MCP app context not available');
				}

				const callResult = await mcp.app.callServerTool({
					name: toolName,
					arguments: { ...args, locale: intl.locale },
				});
				if ((callResult as { isError?: boolean }).isError) throw new Error('Tool returned an error');
				const typedResult = (callResult as { structuredContent?: T })?.structuredContent;
				if (!typedResult) throw new Error('Tool returned no structured content');

				setData(typedResult);
				setIsLoading(false);
				options.onSuccess?.(typedResult);
				return typedResult;
			} catch (e) {
				lastError = e instanceof Error ? e : new Error(String(e));
				console.warn(`[useToolCall] ${toolName} attempt ${attempt + 1} failed:`, lastError.message);
				if (attempt < maxRetries) {
					await sleep(options.retryDelay ?? 1000);
				}
			}
		}

		setError(lastError);
		setIsLoading(false);
		if (lastError) {
			options.onError?.(lastError);
		}
		return null;
	};

	const retry = async (): Promise<T | null> => {
		if (lastArgsRef.current) {
			return execute(lastArgsRef.current);
		}
		return null;
	};

	const reset = () => {
		setIsLoading(false);
		setError(null);
		setData(null);
		lastArgsRef.current = null;
	};

	return { execute, isLoading, error, data, retry, reset };
}

// ============================================
// Typed Tool Hooks
// ============================================

// search_dealers returns DealerSearchOutput shape; mapped to wizard's Dealer shape here
export interface FindDealersResult {
	dealers: Dealer[];
	count?: number;
}

// Raw shape from search_dealers — flat STAR DealerSchema fields.
interface RawDealerSearchResult {
	dealers?: Array<{
		dealerId?: string;
		dealerName?: string;
		street?: string;
		city?: string;
		state?: string;
		zip?: string;
		contactDetails?: string;
		distance?: Dealer['distance'];
		timezone?: string;
	}>;
	count?: number;
}

export function useFindDealers(options?: UseToolCallOptions<FindDealersResult>) {
	const inner = useToolCall<RawDealerSearchResult>('search_dealers');

	const execute = async (args: Record<string, unknown>): Promise<FindDealersResult | null> => {
		const raw = await inner.execute(args);
		if (!raw) return null;

		const mapped: FindDealersResult = {
			dealers: (raw.dealers ?? []).map((d) => ({
				id: d.dealerId ?? '',
				name: d.dealerName ?? '',
				address: {
					street: d.street ?? '',
					city: d.city ?? '',
					state: d.state ?? '',
					zipCode: d.zip,
				},
				phone: d.contactDetails,
				distance: d.distance,
				timezone: d.timezone,
			})),
			count: raw.count,
		};
		options?.onSuccess?.(mapped);
		return mapped;
	};

	return {
		execute,
		isLoading: inner.isLoading,
		error: inner.error,
		reset: inner.reset,
	};
}

// get_service_operations returns services or mileageServices; both are flattened into services.
// Map OperationSchema (opCodeID, serviceOperationsDescription) → local Service shape (id, name)
export interface GetServicesResult {
	services?: Service[];
}

interface RawServiceResult {
	serviceOperations?: Array<{
		opCodeID?: string;
		serviceOperationsDescription?: string;
		price?: number;
		laborHours?: number;
	}>;
	servicesAtClosestIntervals?: Array<{
		intervalMileage: number;
		intervalKilometers?: number;
		serviceOperations?: Array<{
			opCodeID?: string;
			serviceOperationsDescription?: string;
			price?: number;
			laborHours?: number;
		}>;
	}>;
}

function mapOperation(op: {
	opCodeID?: string;
	serviceOperationsDescription?: string;
	price?: number;
	laborHours?: number;
	currency?: string;
}): Service {
	return {
		id: op.opCodeID ?? '',
		name: op.serviceOperationsDescription ?? op.opCodeID ?? '',
		laborHours: op.laborHours,
		priceEstimate: {
			amount: op.price,
			currency: op.currency ?? getMarket().currency,
		},
	};
}

export function useGetServices(options?: UseToolCallOptions<GetServicesResult>) {
	const inner = useToolCall<RawServiceResult>('get_service_operations');

	const execute = async (args: Record<string, unknown>): Promise<GetServicesResult | null> => {
		const raw = await inner.execute(args);
		if (!raw) return null;

		const mapped: GetServicesResult = {};

		if (raw.serviceOperations) {
			mapped.services = raw.serviceOperations.map(mapOperation);
		} else if (raw.servicesAtClosestIntervals) {
			const mileage = typeof args.mileage === 'number' ? args.mileage : 0;
			const unit = args.mileageUnit === 'km' ? 'km' : 'mi';
			const intervalValue = (interval: NonNullable<RawServiceResult['servicesAtClosestIntervals']>[number]) =>
				unit === 'km' ? (interval.intervalKilometers ?? interval.intervalMileage * 1.60934) : interval.intervalMileage;
			const closest = [...raw.servicesAtClosestIntervals].sort(
				(a, b) => Math.abs(intervalValue(a) - mileage) - Math.abs(intervalValue(b) - mileage),
			)[0];
			mapped.services = (closest?.serviceOperations ?? []).map(mapOperation);
		}

		options?.onSuccess?.(mapped);
		return mapped;
	};

	return {
		execute,
		isLoading: inner.isLoading,
		error: inner.error,
		reset: inner.reset,
	};
}

// Raw shape from get_available_time_slots — STAR DayOfWeek/TimeSlot field names.
interface RawTimeSlotsResult {
	dealerId: string;
	availableTimeslots: {
		days: Array<{
			calendarDate: string;
			isOpen: boolean;
			timeslots?: Array<{ time: string; isOpen: boolean }>;
		}>;
	};
}

export interface GetTimeSlotsResult {
	dealerId: string;
	availableTimeslots: Array<{
		date: string;
		isOpen: boolean;
		timeslots: Array<{ time: string; isAvailable: boolean }>;
	}>;
}

export function useGetTimeSlots(options?: UseToolCallOptions<GetTimeSlotsResult>) {
	const inner = useToolCall<RawTimeSlotsResult>('get_available_time_slots');

	const execute = async (args: Record<string, unknown>): Promise<GetTimeSlotsResult | null> => {
		const raw = await inner.execute(args);
		if (!raw) return null;

		const mapped: GetTimeSlotsResult = {
			dealerId: raw.dealerId,
			availableTimeslots: (raw.availableTimeslots?.days ?? []).map((d) => ({
				date: d.calendarDate,
				isOpen: d.isOpen,
				timeslots: (d.timeslots ?? []).map((t) => ({
					time: t.time,
					isAvailable: t.isOpen,
				})),
			})),
		};
		options?.onSuccess?.(mapped);
		return mapped;
	};

	return {
		execute,
		isLoading: inner.isLoading,
		error: inner.error,
		reset: inner.reset,
	};
}

// Raw shape from get_booking_options — STAR TransportationOptionSchema field names.
export interface GetBookingOptionsResult {
	advisors?: Array<{ advisorId: string; name: string }>;
	transportationOptions?: Array<{
		code: string;
		name: string;
		isValet?: boolean;
		isLoanerAvailable?: boolean;
		enabled?: boolean;
		comments?: string;
	}>;
}

export function useGetBookingOptions(options?: UseToolCallOptions<GetBookingOptionsResult>) {
	return useToolCall<GetBookingOptionsResult>('get_booking_options', options);
}

export interface BookAppointmentResult {
	appointment?: {
		appointmentId: string;
		confirmationNumber?: string;
		status: string;
		dealerId: string;
		appointmentDate: string;
		appointmentTime: string;
		vin: string;
	};
}

export function useBookAppointment(options?: UseToolCallOptions<BookAppointmentResult>) {
	// Mutations must never retry automatically: an interrupted response may already be committed.
	return useToolCall<BookAppointmentResult>('book_appointment', {
		...options,
		retryCount: 0,
	});
}
