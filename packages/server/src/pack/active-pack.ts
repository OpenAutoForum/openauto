import {
	type BrandPackConfig,
	type BrandPackProviders,
	type LoadedBrandPack,
	loadBrandPack,
	type SchedulingStore,
} from '@openautoforum/brand-pack';
import { createInMemorySchedulingStore } from '../data/appointment-store.js';
import { parseDealerSearchScope } from '../lib/dealer-search-scope.js';
import { createLogger } from '../lib/logger.js';
import { parseModules } from '../lib/modules.js';
import { DEFAULT_JWT_SECRET, type ResolvedRuntimeConfig, type RuntimeConfig } from '../runtime.js';

const logger = createLogger('active-pack');

interface ActiveState {
	pack: LoadedBrandPack;
	runtime: ResolvedRuntimeConfig;
	schedulingStore: SchedulingStore;
}

// One pack per process: this is not multi-tenant.
let active: ActiveState | undefined;

/** Validates the pack, resolves runtime modules against it and makes it the active pack. */
export function activatePack(pack: unknown, runtime: RuntimeConfig): LoadedBrandPack {
	const requested = parseModules(runtime.modules);
	const loaded = loadBrandPack(pack, requested ? { modules: requested } : {});
	active = {
		pack: loaded,
		runtime: {
			baseUrl: runtime.baseUrl,
			modules: loaded.modules,
			dealerSearchScope: parseDealerSearchScope(runtime.dealerSearchScope, logger),
			jsonResponse: runtime.jsonResponse ?? false,
			jwtSecret: runtime.jwtSecret || DEFAULT_JWT_SECRET,
			...(runtime.locale && { locale: runtime.locale }),
			...(runtime.devUiOrigin && { devUiOrigin: runtime.devUiOrigin }),
			...(runtime.host && { host: runtime.host }),
		},
		schedulingStore: loaded.providers.scheduling ?? createInMemorySchedulingStore(),
	};
	return loaded;
}

export function hasActivePack(): boolean {
	return active !== undefined;
}

export function getActivePack(): LoadedBrandPack {
	if (!active) throw new Error('No active brand pack: call createApp(pack, runtime) first');
	return active.pack;
}

export function getPackConfig(): BrandPackConfig {
	return getActivePack().config;
}

export function getProviders(): BrandPackProviders {
	return getActivePack().providers;
}

export function requireProvider<K extends keyof BrandPackProviders>(key: K): NonNullable<BrandPackProviders[K]> {
	const provider = getProviders()[key];
	if (!provider) throw new Error(`Active brand pack "${getPackConfig().id}" has no "${key}" provider`);
	return provider as NonNullable<BrandPackProviders[K]>;
}

export function getSchedulingStore(): SchedulingStore {
	getActivePack();
	return (active as ActiveState).schedulingStore;
}

export function getRuntime(): ResolvedRuntimeConfig {
	getActivePack();
	return (active as ActiveState).runtime;
}

/** Tests only. */
export function resetActivePack(): void {
	active = undefined;
}
