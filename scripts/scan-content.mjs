#!/usr/bin/env node
// Scans files, staged blobs, stdin or commit messages against a private denylist.
// Without a denylist it prints a notice and exits 0, except in CI (CI=true), where it exits 2.
// Output is `path:line: denylisted term` only; matched terms are never printed.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const SKIP_DIRS = new Set(['node_modules', '.git']);

// Exact, whole-line exceptions (the legal copyright notice). Comments and blank lines are ignored.
function loadAllowedLines() {
	const file = process.env.OPENAUTO_SCAN_ALLOW_FILE ?? join(import.meta.dirname, 'scan-allow.txt');
	try {
		return new Set(
			readFileSync(file, 'utf8')
				.split(/\r?\n/)
				.map((line) => line.trim())
				.filter((line) => line && !line.startsWith('#')),
		);
	} catch {
		return new Set();
	}
}

const allowedLines = loadAllowedLines();

function loadDenylistText() {
	const file = process.env.OPENAUTO_DENYLIST_FILE;
	if (file) return readFileSync(file, 'utf8');
	const b64 = process.env.CONTENT_DENYLIST;
	if (b64) return Buffer.from(b64, 'base64').toString('utf8');
	try {
		return readFileSync(join(homedir(), '.config', 'openauto', 'denylist.txt'), 'utf8');
	} catch {
		return null;
	}
}

function buildMatchers(text) {
	const matchers = [];
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (!line || line.startsWith('#')) continue;
		if (line.length > 2 && line.startsWith('/') && line.endsWith('/')) {
			matchers.push((s) => new RegExp(line.slice(1, -1), 'i').test(s));
		} else {
			const needle = line.toLowerCase();
			matchers.push((s) => s.toLowerCase().includes(needle));
		}
	}
	return matchers;
}

function fail(code, message) {
	process.stderr.write(`scan-content: ${message}\n`);
	process.exit(code);
}

let matchers;
try {
	const text = loadDenylistText();
	if (text === null) {
		// The denylist is private to maintainers. Contributors without one skip the scan; CI must not.
		if (process.env.CI === 'true')
			fail(2, 'no denylist found (set OPENAUTO_DENYLIST_FILE, CONTENT_DENYLIST or ~/.config/openauto/denylist.txt)');
		process.stderr.write('scan-content: private denylist not configured; content scan skipped (CI runs it).\n');
		process.exit(0);
	}
	matchers = buildMatchers(text);
	for (const m of matchers) m('');
} catch (err) {
	fail(2, `could not load denylist (${err instanceof SyntaxError ? 'invalid regex' : 'unreadable'})`);
}
if (matchers.length === 0) fail(2, 'denylist is empty');

let hits = 0;

function scanText(label, text) {
	const lines = text.split(/\r?\n/);
	for (let i = 0; i < lines.length; i++) {
		if (allowedLines.has(lines[i].trim())) continue;
		if (matchers.some((m) => m(lines[i]))) {
			console.log(`${label}:${i + 1}: denylisted term`);
			hits++;
		}
	}
}

function isBinary(buf) {
	return buf.subarray(0, 8000).includes(0);
}

function scanBuffer(label, buf) {
	if (isBinary(buf)) return;
	scanText(label, buf.toString('utf8'));
}

function scanPathName(path, redacted) {
	if (matchers.some((m) => m(path))) {
		console.log(`${redacted}:0: denylisted term`);
		hits++;
	}
}

function scanFile(path) {
	scanBuffer(path, readFileSync(path));
}

function walk(dir) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (SKIP_DIRS.has(entry.name)) continue;
		const full = join(dir, entry.name);
		if (entry.isDirectory()) walk(full);
		else if (entry.isFile()) scanFile(full);
	}
}

function scanTarget(path) {
	if (statSync(path).isDirectory()) walk(path);
	else scanFile(path);
}

function readStdin() {
	return readFileSync(0);
}

const args = process.argv.slice(2);

function main() {
	if (args[0] === '--staged') {
		const out = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'], {
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore'],
			maxBuffer: 1 << 28,
		});
		const paths = out.split('\0').filter(Boolean);
		for (const [i, path] of paths.entries()) {
			const redacted = `<staged path #${i + 1}>`;
			scanPathName(path, redacted);
			const blob = execFileSync('git', ['show', `:${path}`], {
				maxBuffer: 1 << 28,
				stdio: ['ignore', 'pipe', 'ignore'],
			});
			// Never echo a path that itself matches the denylist.
			scanBuffer(matchers.some((m) => m(path)) ? redacted : path, blob);
		}
	} else if (args[0] === '--stdin') {
		scanBuffer('<stdin>', readStdin());
	} else if (args[0] === '--commit-msg') {
		if (!args[1]) fail(2, '--commit-msg requires a file');
		// git does not strip comments for -m/-F, so scan every line up to the scissors line.
		const lines = readFileSync(args[1], 'utf8').split(/\r?\n/);
		const cut = lines.indexOf('# ------------------------ >8 ------------------------');
		scanText(args[1], (cut === -1 ? lines : lines.slice(0, cut)).join('\n'));
	} else if (args[0] === '--dir') {
		const dirs = args.slice(1);
		if (dirs.length === 0) fail(2, '--dir requires a path');
		for (const d of dirs) scanTarget(d);
	} else {
		if (args.length === 0) fail(2, 'no input: pass --staged, --stdin, --commit-msg <file>, --dir <path>... or files');
		for (const f of args) scanTarget(f);
	}
}

try {
	main();
} catch (err) {
	fail(2, `scan failed: ${err.code ?? 'error'}`);
}
process.exit(hits > 0 ? 1 : 0);
