import type { BrandPack } from './providers.js';

/** Identity helper that gives pack authors full type inference. */
export function defineBrandPack(pack: BrandPack): BrandPack {
	return pack;
}
