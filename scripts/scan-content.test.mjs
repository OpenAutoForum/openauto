import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'scan-content.mjs');
const roots = [];

function tmp() {
	const dir = mkdtempSync(join(tmpdir(), 'scan-test-'));
	roots.push(dir);
	return dir;
}

function write(dir, rel, content) {
	const full = join(dir, rel);
	mkdirSync(dirname(full), { recursive: true });
	writeFileSync(full, content);
	return full;
}

function denylist(lines) {
	return write(tmp(), 'denylist.txt', `${lines.join('\n')}\n`);
}

function run(args, { env = {}, input, cwd } = {}) {
	const base = { ...process.env, HOME: tmp() };
	delete base.OPENAUTO_DENYLIST_FILE;
	delete base.CONTENT_DENYLIST;
	return spawnSync(process.execPath, [script, ...args], {
		encoding: 'utf8',
		env: { ...base, ...env },
		input,
		cwd,
	});
}

after(() => {
	for (const dir of roots) rmSync(dir, { recursive: true, force: true });
});

test('reports a hit without printing the term', () => {
	const dir = tmp();
	const file = write(dir, 'a.ts', 'const ok = 1;\nconst x = "ZZSecretBrand";\n');
	const list = denylist(['# comment', 'zzsecretbrand']);
	const res = run([file], { env: { OPENAUTO_DENYLIST_FILE: list } });
	assert.equal(res.status, 1);
	assert.match(res.stdout, /a\.ts:2: denylisted term/);
	assert.ok(!`${res.stdout}${res.stderr}`.toLowerCase().includes('zzsecretbrand'));
});

test('regex lines match case-insensitively', () => {
	const dir = tmp();
	const file = write(dir, 'b.txt', 'we love ACME  Motors here\n');
	const list = denylist(['/acme\\s*motors/']);
	const res = run([file], { env: { OPENAUTO_DENYLIST_FILE: list } });
	assert.equal(res.status, 1);
	assert.match(res.stdout, /b\.txt:1: denylisted term/);
});

test('skips with a one-line notice when no denylist is configured', () => {
	const dir = tmp();
	const file = write(dir, 'a.ts', 'nothing\n');
	const res = run([file], { env: { CI: '' } });
	assert.equal(res.status, 0);
	assert.equal(res.stdout, '');
	assert.match(res.stderr, /^scan-content: private denylist not configured; content scan skipped \(CI runs it\)\.\n$/);
});

test('fails closed in CI when no denylist is available', () => {
	const dir = tmp();
	const file = write(dir, 'a.ts', 'nothing\n');
	const res = run([file], { env: { CI: 'true' } });
	assert.equal(res.status, 2);
});

test('accepts CONTENT_DENYLIST base64', () => {
	const dir = tmp();
	const file = write(dir, 'a.ts', 'x\nzzsecretbrand\n');
	const b64 = Buffer.from('zzsecretbrand\n').toString('base64');
	const res = run([file], { env: { CONTENT_DENYLIST: b64 } });
	assert.equal(res.status, 1);
	assert.match(res.stdout, /a\.ts:2: denylisted term/);
});

test('OPENAUTO_DENYLIST_FILE takes priority over CONTENT_DENYLIST', () => {
	const dir = tmp();
	const file = write(dir, 'a.ts', 'zzsecretbrand\n');
	const list = denylist(['somethingelse']);
	const b64 = Buffer.from('zzsecretbrand\n').toString('base64');
	const res = run([file], { env: { OPENAUTO_DENYLIST_FILE: list, CONTENT_DENYLIST: b64 } });
	assert.equal(res.status, 0);
});

test('clean tree exits 0', () => {
	const dir = tmp();
	write(dir, 'src/a.ts', 'const a = 1;\n');
	const list = denylist(['zzsecretbrand']);
	const res = run(['--dir', dir], { env: { OPENAUTO_DENYLIST_FILE: list } });
	assert.equal(res.status, 0);
	assert.equal(res.stdout, '');
});

test('skips binary files and node_modules, scans dist when passed via --dir', () => {
	const dir = tmp();
	write(dir, 'node_modules/pkg/index.js', 'zzsecretbrand\n');
	write(dir, 'img.bin', Buffer.concat([Buffer.from('zzsecretbrand'), Buffer.from([0, 1, 2])]).toString('latin1'));
	write(dir, 'dist/out.js', 'ok\n');
	const list = denylist(['zzsecretbrand']);
	const env = { OPENAUTO_DENYLIST_FILE: list };
	// node_modules and binary skipped
	const clean = run(['--dir', dir], { env });
	assert.equal(clean.status, 0, clean.stdout);
	// dist is scanned when passed explicitly
	write(dir, 'dist/leak.js', 'x\nzzsecretbrand\n');
	const dirty = run(['--dir', join(dir, 'dist')], { env });
	assert.equal(dirty.status, 1);
	assert.match(dirty.stdout, /leak\.js:2: denylisted term/);
});

test('--stdin scans piped text', () => {
	const list = denylist(['zzsecretbrand']);
	const env = { OPENAUTO_DENYLIST_FILE: list };
	const hit = run(['--stdin'], { env, input: 'line one\nfeat: add ZZSecretBrand\n' });
	assert.equal(hit.status, 1);
	assert.match(hit.stdout, /<stdin>:2: denylisted term/);
	assert.ok(!`${hit.stdout}${hit.stderr}`.toLowerCase().includes('zzsecretbrand'));
	const ok = run(['--stdin'], { env, input: 'all fine\n' });
	assert.equal(ok.status, 0);
});

test('--commit-msg scans a commit message file', () => {
	const dir = tmp();
	const list = denylist(['zzsecretbrand']);
	const env = { OPENAUTO_DENYLIST_FILE: list };
	const bad = write(dir, 'MSG1', 'feat: thing\n\nfor zzsecretbrand\n');
	const good = write(dir, 'MSG2', 'feat: thing\n');
	const hit = run(['--commit-msg', bad], { env });
	assert.equal(hit.status, 1);
	assert.match(hit.stdout, /MSG1:3: denylisted term/);
	assert.equal(run(['--commit-msg', good], { env }).status, 0);
});

test('--staged scans the staged blob, not the working file', () => {
	const repo = tmp();
	const git = (...a) => spawnSync('git', a, { cwd: repo, encoding: 'utf8' });
	git('init', '-q');
	const list = denylist(['zzsecretbrand']);
	const env = { OPENAUTO_DENYLIST_FILE: list };
	write(repo, 'a.ts', 'zzsecretbrand\n');
	git('add', 'a.ts');
	write(repo, 'a.ts', 'clean now\n'); // working copy is clean, staged blob is not
	const res = run(['--staged'], { env, cwd: repo });
	assert.equal(res.status, 1);
	assert.match(res.stdout, /a\.ts:1: denylisted term/);
});

test('--staged redacts path names that match the denylist', () => {
	const repo = tmp();
	const git = (...a) => spawnSync('git', a, { cwd: repo, encoding: 'utf8' });
	git('init', '-q');
	const env = { OPENAUTO_DENYLIST_FILE: denylist(['zzsecretbrand']) };
	write(repo, 'zzsecretbrand-notes.txt', 'zzsecretbrand inside\n');
	git('add', '.');
	const res = run(['--staged'], { env, cwd: repo });
	assert.equal(res.status, 1);
	assert.match(res.stdout, /<staged path #1>:0: denylisted term/);
	assert.match(res.stdout, /<staged path #1>:1: denylisted term/);
	assert.ok(!`${res.stdout}${res.stderr}`.toLowerCase().includes('zzsecretbrand'));
});

test('--commit-msg scans # lines but stops at the scissors line', () => {
	const dir = tmp();
	const env = { OPENAUTO_DENYLIST_FILE: denylist(['zzsecretbrand']) };
	const hash = write(dir, 'MSG1', 'feat: thing\n\n# zzsecretbrand\n');
	const hit = run(['--commit-msg', hash], { env });
	assert.equal(hit.status, 1);
	assert.match(hit.stdout, /MSG1:3: denylisted term/);
	const scissors = write(
		dir,
		'MSG2',
		'feat: thing\n# ------------------------ >8 ------------------------\nzzsecretbrand\n',
	);
	assert.equal(run(['--commit-msg', scissors], { env }).status, 0);
});

test('accepts an exact allowlisted line but still reports the term elsewhere', () => {
	const dir = tmp();
	write(dir, 'NOTICE', 'Example Product\nCopyright 2026 Acme Corp\n');
	write(dir, 'src/a.ts', 'const vendor = "Acme Corp";\n// Copyright 2026 Acme Corp and more\n');
	const allow = write(tmp(), 'allow.txt', '# comment\nCopyright 2026 Acme Corp\n');
	const res = run(['--dir', dir], {
		env: { OPENAUTO_DENYLIST_FILE: denylist(['acme']), OPENAUTO_SCAN_ALLOW_FILE: allow },
	});
	assert.equal(res.status, 1);
	assert.doesNotMatch(res.stdout, /NOTICE/);
	assert.match(res.stdout, /src\/a\.ts:1: denylisted term/);
	assert.match(res.stdout, /src\/a\.ts:2: denylisted term/);
});
