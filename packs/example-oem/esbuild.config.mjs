// esbuild config for @openautoforum/example-oem: per-file ESM output, dependencies stay external.
import { glob } from 'node:fs/promises';
import * as esbuild from 'esbuild';

const entryPoints = [];
for await (const file of glob('src/**/*.ts', {
	exclude: (f) => f.endsWith('.test.ts') || f.endsWith('.test-util.ts'),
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
