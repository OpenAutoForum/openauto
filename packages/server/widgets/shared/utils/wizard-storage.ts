/**
 * Wizard Storage — Instance-scoped state persistence
 *
 * Provides localStorage-backed state persistence scoped by `viewUUID`
 * (a server-generated unique ID per tool call). This prevents state
 * leakage between multiple widget instances of the same type.
 *
 * Follows the MCP Apps "Persisting view state" pattern:
 * @see https://modelcontextprotocol.github.io/ext-apps/api/documents/Patterns.html#persisting-view-state
 *
 * Keys are prefixed with `openauto:<packId>` so two packs served from the same
 * host origin never read each other's wizard state.
 *
 * Design note: This abstraction is the seam where server-side persistence
 * (via app-only tools + WizardStateProvider) can be swapped in later.
 */

import { readOpenAutoConfig } from './open-auto-config.js';

export type BookingResult = {
	appointmentId: string;
	confirmationNumber: string;
};

export interface WizardStore<T> {
	/** Read persisted wizard state, or null if none exists */
	read(): T | null;
	/** Write wizard state to storage */
	write(state: T): void;
	/** Read the completed flag */
	readCompleted(): boolean;
	/** Write the completed flag */
	writeCompleted(completed: boolean): void;
	/** Read the persisted booking result */
	readBookingResult(): BookingResult | null;
	/** Write the booking result (pass null to clear) */
	writeBookingResult(result: BookingResult | null): void;
}

/** `openauto:<packId>`, from the injected pack config. */
export function storageKeyPrefix(): string {
	return `openauto:${readOpenAutoConfig()?.brand?.id ?? 'default'}`;
}

/**
 * Create a wizard store scoped by viewUUID.
 *
 * If `viewUUID` is undefined (not yet available from the host),
 * all operations are no-ops — reads return null, writes are skipped.
 * This prevents unscoped writes to a shared key.
 *
 * @param baseKey - The wizard type key (e.g., 'wizard-booking'), stored under `openauto:<packId>:`
 * @param viewUUID - Server-generated unique ID from `CallToolResult._meta.viewUUID`
 */
export function createWizardStore<T>(baseKey: string, viewUUID: string | undefined): WizardStore<T> {
	const scopedKey = viewUUID ? `${storageKeyPrefix()}:${baseKey}:${viewUUID}` : null;
	const completedKey = scopedKey ? `${scopedKey}:completed` : null;
	const bookingResultKey = scopedKey ? `${scopedKey}:booking-result` : null;

	return {
		read(): T | null {
			if (!scopedKey) return null;
			try {
				const raw = localStorage.getItem(scopedKey);
				if (!raw) return null;
				return JSON.parse(raw) as T;
			} catch {
				return null;
			}
		},

		write(state: T): void {
			if (!scopedKey) return;
			try {
				localStorage.setItem(scopedKey, JSON.stringify(state));
			} catch {
				// localStorage may be unavailable in sandboxed iframes
			}
		},

		readCompleted(): boolean {
			if (!completedKey) return false;
			try {
				return localStorage.getItem(completedKey) === 'true';
			} catch {
				return false;
			}
		},

		writeCompleted(completed: boolean): void {
			if (!completedKey) return;
			try {
				localStorage.setItem(completedKey, String(completed));
			} catch {
				// localStorage may be unavailable in sandboxed iframes
			}
		},

		readBookingResult(): BookingResult | null {
			if (!bookingResultKey) return null;
			try {
				const raw = localStorage.getItem(bookingResultKey);
				return raw ? (JSON.parse(raw) as BookingResult) : null;
			} catch {
				return null;
			}
		},

		writeBookingResult(result: BookingResult | null): void {
			if (!bookingResultKey) return;
			try {
				if (result) {
					localStorage.setItem(bookingResultKey, JSON.stringify(result));
				} else {
					localStorage.removeItem(bookingResultKey);
				}
			} catch {
				// localStorage may be unavailable in sandboxed iframes
			}
		},
	};
}
