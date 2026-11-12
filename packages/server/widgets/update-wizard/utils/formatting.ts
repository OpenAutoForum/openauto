import type { Service, TransportOption } from '../types.js';

/** Display name for a Service (operation). Prefers the human description. */
export function serviceLabel(service: Service): string {
	return service.serviceOperationsDescription || service.opCodeDescription || service.opCodeID;
}

/** Display name for an inline appointment service operation. */
export function appointmentServiceLabel(operation: {
	opCodeID: string;
	opCodeDescription?: string;
	serviceOperationsDescription?: string;
}): string {
	return operation.serviceOperationsDescription || operation.opCodeDescription || operation.opCodeID;
}

/**
 * Resolve a list of service op-code IDs to display names.
 * Looks up first in the available services list, then in the appointment's
 * original inline service operations, then falls back to the raw id.
 */
export function resolveServiceNames(
	opCodeIDs: string[],
	availableServices: Service[],
	originalOperations: Array<{
		opCodeID: string;
		opCodeDescription?: string;
		serviceOperationsDescription?: string;
	}>,
): string {
	if (opCodeIDs.length === 0) return '';
	const names = opCodeIDs.map((opCodeID) => {
		const availableMatch = availableServices.find((service) => service.opCodeID === opCodeID);
		if (availableMatch) return serviceLabel(availableMatch);
		const originalMatch = originalOperations.find((operation) => operation.opCodeID === opCodeID);
		if (originalMatch) return appointmentServiceLabel(originalMatch);
		return opCodeID;
	});
	return names.join(', ');
}

/**
 * Resolve a transport code to its display name.
 * Falls back to the original appointment transport name, then the raw code.
 */
export function resolveTransportName(
	transportCode: string | undefined,
	availableTransportOptions: TransportOption[],
	originalName?: string,
): string | undefined {
	if (!transportCode) return undefined;
	const match = availableTransportOptions.find((option) => option.code === transportCode);
	return match?.name || originalName || transportCode;
}
