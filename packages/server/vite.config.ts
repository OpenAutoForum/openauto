import { readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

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

// Each widget is built on its own (scripts/build-widgets.mjs sets OPENAUTO_WIDGET) into one self-contained JS file and
// one CSS file, so the server can inline both into the widget's ui:// resource and the host fetches nothing to render.
const widget = process.env.OPENAUTO_WIDGET;
const entries = getWidgetEntries();
if (widget && !entries[widget]) throw new Error(`Unknown widget "${widget}"`);

export default defineConfig(({ mode }) => ({
	plugins: [tailwindcss(), react(), babel({ presets: [reactCompilerPreset()] })],
	root: 'widgets',
	define: {
		'process.env.NODE_ENV': JSON.stringify(mode === 'development' ? 'development' : 'production'),
	},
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
		emptyOutDir: !widget,
		lib: {
			entry: widget ? { [widget]: entries[widget] } : entries,
			formats: ['es'],
			fileName: (_format, entryName) => `${entryName}.js`,
		},
		rolldownOptions: {
			output: {
				assetFileNames: widget ? `${widget}.[ext]` : '[name].[ext]',
				codeSplitting: !widget,
				// Minify syntax and whitespace but keep identifiers: mangled short names are arbitrary and can trip content scanning.
				// Vite skips whitespace minification for ES library builds by default (codegen: false); re-enable it here.
				minify: { compress: true, mangle: false, codegen: true },
			},
		},
		assetsInlineLimit: 100000,
		cssCodeSplit: false,
	},
}));
