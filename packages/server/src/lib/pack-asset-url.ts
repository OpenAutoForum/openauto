import { getRuntime } from '../pack/active-pack.js';

export const PACK_ASSETS_PREFIX = '/pack-assets/';

/** Pack data may reference its own assets as `/pack-assets/...`; hosts need absolute URLs. */
export function resolvePackAssetUrl(href: string): string;
export function resolvePackAssetUrl(href: string | undefined): string | undefined;
export function resolvePackAssetUrl(href: string | undefined): string | undefined {
	if (!href?.startsWith(PACK_ASSETS_PREFIX)) return href;
	return `${getRuntime().baseUrl.replace(/\/+$/, '')}${href}`;
}
