#!/usr/bin/env node
// Builds every widget in widgets/<name>/index.tsx into dist/widget-ui/<name>.js and <name>.css, one Vite build per
// widget so each bundle is self-contained (no shared chunks) and can be inlined into its ui:// resource.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const widgetsDir = join(root, 'widgets');
const widgets = readdirSync(widgetsDir, { withFileTypes: true })
	.filter((entry) => entry.isDirectory() && existsSync(join(widgetsDir, entry.name, 'index.tsx')))
	.map((entry) => entry.name);
const viteBin = join(root, 'node_modules', 'vite', 'bin', 'vite.js');

rmSync(join(root, 'dist', 'widget-ui'), { recursive: true, force: true });

function build(widget) {
	return new Promise((resolve, reject) => {
		// Each worker owns distinct output files. Vite 8.4 otherwise locks the entire project.
		const child = spawn(process.execPath, [viteBin, 'build', '--bypass-lock', '--logLevel', 'warn'], {
			cwd: root,
			stdio: 'inherit',
			env: { ...process.env, OPENAUTO_WIDGET: widget },
		});
		child.on('error', reject);
		child.on('exit', (code) =>
			code === 0 ? resolve() : reject(new Error(`widget ${widget}: vite build exited ${code}`)),
		);
	});
}

const queue = [...widgets];
const workers = Array.from({ length: Math.min(queue.length, Math.max(1, availableParallelism() - 1)) }, async () => {
	for (let widget = queue.shift(); widget; widget = queue.shift()) await build(widget);
});
await Promise.all(workers);
console.log(`built ${widgets.length} widgets: ${widgets.join(', ')}`);
