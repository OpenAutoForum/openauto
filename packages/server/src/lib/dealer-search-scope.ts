/**
 * Dealer Search Scope
 *
 * Parses DEALER_SEARCH_SCOPE into one of three policies for search_dealers:
 * - a fixed radius in miles (default: 50, matching pre-existing behavior)
 * - "unlimited" — no radius cutoff, rank by distance only
 * - "country:<ISO-2>" — restrict candidates to that country, then rank by
 *   distance with no radius cutoff within the country
 *
 * An unrecognized value falls back to the 50mi default and logs a warning —
 * it never throws.
 *
 * Note that a well-formed but nonexistent code (`country:zz`, or the typo
 * `country:su` for `country:us`) parses successfully here and legitimately
 * matches no dealer. Detecting that requires the brand's dealer set, so
 * search_dealers warns about it at filter time rather than this parser
 * validating against an ISO list.
 */

const DEFAULT_RADIUS_MILES = 50;

export type DealerSearchScope =
	| { kind: 'radius'; maxMiles: number }
	| { kind: 'unlimited' }
	| { kind: 'country'; countryCode: string };

export interface ScopeLogger {
	warn: (obj: Record<string, unknown>, msg: string) => void;
}

const noopLogger: ScopeLogger = { warn: () => {} };

export function parseDealerSearchScope(raw: string | undefined, logger: ScopeLogger = noopLogger): DealerSearchScope {
	raw = raw?.trim().toLowerCase();
	if (!raw) return { kind: 'radius', maxMiles: DEFAULT_RADIUS_MILES };

	if (raw === 'unlimited') return { kind: 'unlimited' };

	const countryMatch = /^country:([a-z]{2})$/i.exec(raw);
	if (countryMatch) {
		return { kind: 'country', countryCode: countryMatch[1].toUpperCase() };
	}

	const n = Number(raw);
	if (Number.isFinite(n) && n > 0) {
		return { kind: 'radius', maxMiles: n };
	}

	logger.warn({ raw }, 'Invalid DEALER_SEARCH_SCOPE, falling back to 50mi radius');
	return { kind: 'radius', maxMiles: DEFAULT_RADIUS_MILES };
}
