import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

let cached: string | undefined;

/** `<package>/dist/widget-ui`, resolved from this module so it works from `src` (tests), `dist` and an npm install. */
export function resolveWidgetAssetsDir(): string {
	if (cached) return cached;
	let dir = dirname(fileURLToPath(import.meta.url));
	while (!existsSync(join(dir, 'package.json')) && dirname(dir) !== dir) dir = dirname(dir);
	cached = join(dir, 'dist', 'widget-ui');
	return cached;
}
