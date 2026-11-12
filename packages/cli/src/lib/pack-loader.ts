import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CliError, errorMessage } from '../errors.js';

const CONDITIONS = ['import', 'node', 'default'];

function isPath(specifier: string): boolean {
	return specifier.startsWith('.') || isAbsolute(specifier);
}

function splitSpecifier(specifier: string): { name: string; subpath: string } {
	const parts = specifier.split('/');
	const size = specifier.startsWith('@') ? 2 : 1;
	const rest = parts.slice(size).join('/');
	return { name: parts.slice(0, size).join('/'), subpath: rest ? `./${rest}` : '.' };
}

function resolveTarget(target: unknown): string | undefined {
	if (typeof target === 'string') return target;
	if (Array.isArray(target)) {
		for (const entry of target) {
			const found = resolveTarget(entry);
			if (found) return found;
		}
		return undefined;
	}
	if (target && typeof target === 'object') {
		for (const [condition, value] of Object.entries(target)) {
			if (CONDITIONS.includes(condition)) {
				const found = resolveTarget(value);
				if (found) return found;
			}
		}
	}
	return undefined;
}

/**
 * Resolves a bare specifier from `cwd`'s node_modules using ESM `import` conditions,
 * so import-only packages (no `require` export) are found. Returns undefined when not installed there.
 */
export function resolveFromCwd(specifier: string, cwd: string): string | undefined {
	const { name, subpath } = splitSpecifier(specifier);
	for (let dir = resolve(cwd); ; dir = dirname(dir)) {
		const pkgDir = join(dir, 'node_modules', name);
		const manifest = join(pkgDir, 'package.json');
		if (existsSync(manifest)) {
			const pkg = JSON.parse(readFileSync(manifest, 'utf8')) as { exports?: unknown; main?: string };
			let target: string | undefined;
			if (pkg.exports !== undefined) {
				const exportsMap = pkg.exports as Record<string, unknown>;
				const isSubpathMap =
					typeof exportsMap === 'object' && !Array.isArray(exportsMap) && Object.keys(exportsMap)[0]?.startsWith('.');
				target = resolveTarget(isSubpathMap ? exportsMap[subpath] : subpath === '.' ? pkg.exports : undefined);
			} else {
				target = subpath === '.' ? (pkg.main ?? 'index.js') : subpath;
			}
			return target ? join(pkgDir, target) : undefined;
		}
		if (dirname(dir) === dir) return undefined;
	}
}

/**
 * Imports a brand pack module and returns its default export.
 * Paths resolve against `cwd`; package names resolve from `cwd` first, then from the CLI's own dependencies.
 */
export async function importPack(specifier: string, cwd: string = process.cwd()): Promise<unknown> {
	let target: string;
	if (isPath(specifier)) {
		target = pathToFileURL(resolve(cwd, specifier)).href;
	} else {
		let local: string | undefined;
		try {
			local = resolveFromCwd(specifier, cwd);
		} catch {
			local = undefined;
		}
		target = local ? pathToFileURL(local).href : specifier;
	}
	let mod: { default?: unknown };
	try {
		mod = await import(target);
	} catch (error) {
		const code = (error as { code?: string }).code;
		if (code === 'ERR_MODULE_NOT_FOUND' || code === 'MODULE_NOT_FOUND') {
			throw new CliError(`Brand pack "${specifier}" was not found; install it or pass a path to the pack module.`, {
				cause: error,
			});
		}
		throw new CliError(`Brand pack "${specifier}" failed to load: ${errorMessage(error)}`, { cause: error });
	}
	if (mod.default === undefined) {
		throw new CliError(`Brand pack "${specifier}" has no default export; export the pack with defineBrandPack().`);
	}
	return mod.default;
}
