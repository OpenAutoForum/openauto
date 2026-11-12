import { type BrandPackConfig, BrandPackConfigSchema, type OpenAutoModule, PACK_API_VERSION } from './config.js';
import type { BrandPackProviders, LoadedBrandPack } from './providers.js';

export type BrandPackErrorCode = 'API_VERSION' | 'INVALID_CONFIG' | 'MISSING_PROVIDER' | 'MODULE_NOT_IN_PACK';

export class BrandPackError extends Error {
	readonly code: BrandPackErrorCode;

	constructor(code: BrandPackErrorCode, message: string) {
		super(message);
		this.name = 'BrandPackError';
		this.code = code;
	}
}

export const MODULE_PROVIDERS: Record<OpenAutoModule, (keyof BrandPackProviders)[]> = {
	serviceScheduler: ['customers', 'dealers', 'service'],
	inventory: ['inventory', 'dealers'],
	productComparison: ['catalog'],
};

export function loadBrandPack(pack: unknown, options: { modules?: OpenAutoModule[] } = {}): LoadedBrandPack {
	if (typeof pack !== 'object' || pack === null || Array.isArray(pack)) {
		throw new BrandPackError('INVALID_CONFIG', 'Brand pack must be an object with apiVersion, config and providers');
	}
	const candidate = pack as { apiVersion?: unknown; config?: unknown; providers?: unknown; assetsDir?: unknown };

	if (candidate.apiVersion !== PACK_API_VERSION) {
		throw new BrandPackError(
			'API_VERSION',
			`Brand pack apiVersion ${String(candidate.apiVersion)} is not supported; this core supports apiVersion ${PACK_API_VERSION}`,
		);
	}

	const parsed = BrandPackConfigSchema.safeParse(candidate.config);
	if (!parsed.success) {
		const issues = parsed.error.issues
			.map((issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`)
			.join('; ');
		throw new BrandPackError('INVALID_CONFIG', `Invalid brand pack config: ${issues}`);
	}
	const config: BrandPackConfig = parsed.data;

	if (typeof candidate.providers !== 'object' || candidate.providers === null) {
		throw new BrandPackError('INVALID_CONFIG', 'Brand pack providers must be an object');
	}
	const providers = candidate.providers as BrandPackProviders;

	let modules = config.modules;
	if (options.modules) {
		const unknown = options.modules.filter((module) => !config.modules.includes(module));
		if (unknown.length > 0) {
			throw new BrandPackError(
				'MODULE_NOT_IN_PACK',
				`Module "${unknown.join('", "')}" is not declared by pack "${config.id}" (declares: ${config.modules.join(', ')})`,
			);
		}
		modules = options.modules;
	}

	for (const module of modules) {
		for (const provider of MODULE_PROVIDERS[module]) {
			if (!providers[provider]) {
				throw new BrandPackError('MISSING_PROVIDER', `Module "${module}" requires provider "${provider}"`);
			}
		}
	}

	return {
		apiVersion: PACK_API_VERSION,
		config,
		providers,
		modules,
		...(typeof candidate.assetsDir === 'string' ? { assetsDir: candidate.assetsDir } : {}),
	};
}
