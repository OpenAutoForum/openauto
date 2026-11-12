import { readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin, transformWithEsbuild } from 'vite';

const __dirname = import.meta.dirname;
const require = createRequire(import.meta.url);
let zodV4CorePath: string | undefined;
try {
	zodV4CorePath = require.resolve('zod/v4/core');
} catch {}

function getWidgetEntries(): Record<string, string> {
	const widgetsDir = resolve(__dirname, 'widgets');
	const entries: Record<string, string> = {};
	try {
		for (const name of readdirSync(widgetsDir)) {
			const widgetPath = resolve(widgetsDir, name);
			if (!statSync(widgetPath).isDirectory() || name === 'shared') continue;
			const entryPath = resolve(widgetPath, 'index.tsx');
			try {
				statSync(entryPath);
				entries[name] = entryPath;
			} catch {}
		}
	} catch {}
	return entries;
}

const KEEP_IDENTIFIERS = { minifyIdentifiers: false, minifySyntax: true, minifyWhitespace: true } as const;

/** Vite forces minifyWhitespace off for ES library builds; re-minify each chunk, still keeping identifiers. */
function minifyKeepingIdentifiers(): Plugin {
	return {
		name: 'minify-keeping-identifiers',
		apply: 'build',
		// generateBundle runs after Vite's own esbuild renderChunk, which would re-add whitespace.
		async generateBundle(_options, bundle) {
			for (const chunk of Object.values(bundle)) {
				if (chunk.type !== 'chunk') continue;
				chunk.code = (
					await transformWithEsbuild(chunk.code, chunk.fileName, { ...KEEP_IDENTIFIERS, format: 'esm' })
				).code;
			}
		},
	};
}

export default defineConfig(({ command, mode }) => ({
	plugins: [tailwindcss(), react({ babel: { plugins: ['babel-plugin-react-compiler'] } }), minifyKeepingIdentifiers()],
	root: 'widgets',
	define: {
		'process.env.NODE_ENV': JSON.stringify(mode === 'development' ? 'development' : 'production'),
	},
	// Minify syntax and whitespace but keep identifiers: mangled short names are arbitrary and can trip content scanning.
	...(command === 'build' && {
		esbuild: KEEP_IDENTIFIERS,
	}),
	resolve: {
		dedupe: ['react', 'react-dom', 'react/jsx-runtime'],
		alias: zodV4CorePath
			? {
					// Ensure @hookform/resolvers can load the internal Zod v4 core entrypoint.
					// Zod publishes "zod/v4/core" via package.json exports, but Vite's bundler
					// occasionally fails to resolve that subpath from prebundled ESM deps.
					// This explicit alias matches the runtime resolution that Node would use.
					'zod/v4/core': zodV4CorePath,
				}
			: {},
	},
	build: {
		outDir: '../dist/widget-ui',
		emptyOutDir: true,
		lib: {
			entry: getWidgetEntries(),
			formats: ['es'],
			fileName: (_format, entryName) => `${entryName}.js`,
		},
		rollupOptions: {
			output: { assetFileNames: '[name].[ext]' },
		},
		minify: 'esbuild',
		assetsInlineLimit: 100000,
		cssCodeSplit: false,
	},
}));
