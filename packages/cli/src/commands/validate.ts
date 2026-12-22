import { BrandPackConfigSchema, loadBrandPack, PACK_API_VERSION } from '@openautoforum/brand-pack';
import { errorMessage } from '../errors.js';
import { importPack } from '../lib/pack-loader.js';

/** Loads a pack module and validates it, reporting each config issue with its zod path. */
export async function validatePack(specifier: string, cwd?: string): Promise<{ ok: boolean; errors: string[] }> {
	let pack: unknown;
	try {
		pack = await importPack(specifier, cwd);
	} catch (error) {
		return { ok: false, errors: [errorMessage(error)] };
	}

	const candidate = pack as { apiVersion?: unknown; config?: unknown };
	if (typeof pack === 'object' && pack !== null && candidate.apiVersion === PACK_API_VERSION) {
		const parsed = BrandPackConfigSchema.safeParse(candidate.config);
		if (!parsed.success) {
			return {
				ok: false,
				errors: parsed.error.issues.map(
					(issue) => `${['config', ...issue.path.map(String)].join('.')}: ${issue.message}`,
				),
			};
		}
	}

	try {
		loadBrandPack(pack);
		return { ok: true, errors: [] };
	} catch (error) {
		return { ok: false, errors: [errorMessage(error)] };
	}
}
