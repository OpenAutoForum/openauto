// esbuild config for @openautoforum/standards.
//
// Each subdirectory's index.ts re-exports its sibling contracts.ts / types.ts files,
// so those must be compiled as separate output files — not just the index entry points.
// Mastra's bundler follows re-exports from dist/*/index.js and requires the sibling
// .js files to exist on disk.
import { glob } from 'node:fs/promises';
import * as esbuild from 'esbuild';

// Collect all .ts source files, excluding the json-schema generator (not a build output).
const entryPoints = [];
for await (const file of glob('src/**/*.ts', {
	exclude: (f) => f.includes('json-schema') || f.endsWith('.test.ts'),
})) {
	entryPoints.push(file);
}

await esbuild.build({
	entryPoints,
	bundle: false, // each file compiled individually — no inlining; zod stays external
	platform: 'node',
	format: 'esm',
	outdir: 'dist',
	outbase: 'src',
});
