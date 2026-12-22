import { type OpenAutoModule, OpenAutoModuleSchema } from '@openautoforum/brand-pack';
import { getRuntime } from '../pack/active-pack.js';

export { type OpenAutoModule, OpenAutoModuleSchema };
export const ALL_MODULES: readonly OpenAutoModule[] = OpenAutoModuleSchema.options;

/**
 * Parses a runtime module list. `undefined` means "use the pack's modules"; an explicit empty,
 * unknown or duplicate entry is a configuration error.
 */
export function parseModules(requested: OpenAutoModule[] | string | undefined): OpenAutoModule[] | undefined {
	if (requested === undefined) return undefined;
	const candidates = typeof requested === 'string' ? requested.split(',').map((module) => module.trim()) : requested;
	if (candidates.length === 0) throw new Error('OPEN_AUTO_MODULES must enable at least one module.');
	const modules: OpenAutoModule[] = [];
	for (const candidate of candidates) {
		const parsed = OpenAutoModuleSchema.safeParse(candidate);
		if (!parsed.success) {
			throw new Error(`Invalid OPEN_AUTO_MODULES module "${candidate}". Valid modules: ${ALL_MODULES.join(', ')}.`);
		}
		if (modules.includes(parsed.data)) throw new Error(`Duplicate OPEN_AUTO_MODULES module "${candidate}".`);
		modules.push(parsed.data);
	}
	return modules;
}

/** Resolved once at activation, never from request or widget visibility. */
export function getEnabledModules(): OpenAutoModule[] {
	return getRuntime().modules;
}

/** Inventory uses the account location and dealer discovery; catalog research does not. */
export function needsCustomerAndDealerTools(modules: readonly OpenAutoModule[]): boolean {
	return modules.includes('serviceScheduler') || modules.includes('inventory');
}

/** OAuth scopes of the served tools: profile always, vehicles and scheduling only when those tools exist. */
export function servedOAuthScopes(modules: readonly OpenAutoModule[], ownedVehicles: boolean): string[] {
	return [
		'profile',
		...(servesOwnedVehicles(modules, ownedVehicles) ? ['vehicles'] : []),
		...(modules.includes('serviceScheduler') ? ['scheduling'] : []),
	];
}

/** Owned-vehicle tools need the customer tools and a pack that serves owned-vehicle records. */
export function servesOwnedVehicles(modules: readonly OpenAutoModule[], ownedVehicles: boolean): boolean {
	return ownedVehicles && needsCustomerAndDealerTools(modules);
}
