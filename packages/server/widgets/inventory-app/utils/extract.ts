import type { SearchOutput, ToolResult } from '../types/inventory.js';
import { isRecord } from './helpers.js';

export function extractStructuredContent(raw: unknown): unknown {
	if (isRecord(raw) && 'structuredContent' in raw) {
		return (raw as ToolResult).structuredContent;
	}
	return raw;
}

export function extractToolErrorMessage(raw: unknown): string | null {
	if (!isRecord(raw) || raw.isError !== true) {
		return null;
	}

	const content = Array.isArray(raw.content) ? raw.content : [];
	for (const item of content) {
		if (isRecord(item) && item.type === 'text' && typeof item.text === 'string' && item.text.trim()) {
			return item.text.trim();
		}
	}

	return 'The inventory request could not be completed.';
}

export function hasSearchPayload(raw: unknown): boolean {
	return isRecord(raw) && Array.isArray((raw as SearchOutput).results);
}

/** A failed or malformed tool response is not a successful search with zero matches. */
export function requireSearchPayload(raw: unknown, fallbackError: string): unknown {
	const error = extractToolErrorMessage(raw);
	const payload = extractStructuredContent(raw);
	if (error || !hasSearchPayload(payload)) {
		throw new Error(error ?? fallbackError);
	}
	return payload;
}
