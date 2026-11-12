import { errorMessage } from '../errors.js';
import { isLoopbackHost } from './hosts.js';

export interface SmokeCheck {
	name: string;
	ok: boolean;
	detail?: string;
}

export interface SmokeReport {
	ok: boolean;
	checks: SmokeCheck[];
}

/** Collects named checks; a throwing check is recorded as failed instead of aborting the run. */
export class CheckList {
	readonly checks: SmokeCheck[] = [];

	async run<T>(name: string, fn: () => Promise<{ value: T; detail?: string }>): Promise<T | undefined> {
		try {
			const { value, detail } = await fn();
			this.checks.push({ name, ok: true, ...(detail && { detail }) });
			return value;
		} catch (error) {
			this.checks.push({ name, ok: false, detail: errorMessage(error) });
			return undefined;
		}
	}

	skip(name: string, reason: string): void {
		this.checks.push({ name, ok: false, detail: `skipped: ${reason}` });
	}

	report(): SmokeReport {
		return { ok: this.checks.length > 0 && this.checks.every((check) => check.ok), checks: this.checks };
	}
}

export function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message);
}

export function normalizeBaseUrl(baseUrl: string): string {
	const url = new URL(baseUrl);
	if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error(`Not an http(s) URL: ${baseUrl}`);
	return url.href.replace(/\/+$/, '').replace(/\/mcp$/, '');
}

function canonicalUrl(value: string): string | undefined {
	try {
		const url = new URL(value);
		if (isLoopbackHost(url.hostname)) url.hostname = 'localhost';
		return url.href.replace(/\/+$/, '');
	} catch {
		return undefined;
	}
}

/** URL equality that treats the loopback hosts localhost, 127.0.0.1 and ::1 as the same host. */
export function sameUrl(a: unknown, b: string): boolean {
	if (typeof a !== 'string') return false;
	const left = canonicalUrl(a);
	return left !== undefined && left === canonicalUrl(b);
}

/** Origin equality with the same loopback equivalence as {@link sameUrl}. */
export function sameOrigin(a: string, b: string): boolean {
	return sameUrl(new URL(a).origin, new URL(b).origin);
}

export async function getJson(url: string): Promise<Record<string, unknown>> {
	const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
	assert(response.status === 200, `GET ${new URL(url).pathname} returned HTTP ${response.status}`);
	return (await response.json()) as Record<string, unknown>;
}
