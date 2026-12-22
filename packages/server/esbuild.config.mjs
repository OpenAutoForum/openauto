// esbuild config for @openautoforum/server: per-file ESM output, dependencies stay external.
import { glob } from 'node:fs/promises';
import * as esbuild from 'esbuild';

const entryPoints = [];
for await (const file of glob('src/**/*.ts', {
	// test-support holds internal fixtures (test pack, helpers) and is not published.
	exclude: (f) => f.endsWith('.test.ts') || f.includes('test-support'),
})) {
	entryPoints.push(file);
}

await esbuild.build({
	entryPoints,
	bundle: false,
	platform: 'node',
	format: 'esm',
	outdir: 'dist',
	outbase: 'src',
});
