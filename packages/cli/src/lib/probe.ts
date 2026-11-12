import { lookup as osLookup, Resolver } from 'node:dns';
import { get } from 'node:https';
import type { LookupFunction } from 'node:net';

/** Returns the HTTP status of GET `url`; rejects after `timeoutMs` or when `signal` aborts. */
export type HealthProbe = (url: string, timeoutMs: number, signal?: AbortSignal) => Promise<number>;

// One short attempt per probe: the caller already retries with backoff until its deadline.
const resolver = new Resolver({ timeout: 1000, tries: 1 });
resolver.setServers(['1.1.1.1', '8.8.8.8']);

// Only fall back to the OS resolver when public DNS itself is unreachable; asking the OS about a name that
// does not exist yet would cache the negative answer locally and break the URL for minutes.
const RESOLVER_UNREACHABLE = new Set(['ETIMEOUT', 'ECONNREFUSED', 'EREFUSED', 'ECONNRESET', 'ESERVFAIL']);

/** Resolves through public DNS first: a fresh Quick Tunnel hostname may not exist yet for the OS resolver. */
const publicLookup: LookupFunction = (hostname, options, callback) => {
	resolver.resolve4(hostname, (error, addresses) => {
		if (error && RESOLVER_UNREACHABLE.has(error.code ?? '')) return osLookup(hostname, options, callback);
		if (error || addresses.length === 0) {
			return callback(error ?? Object.assign(new Error(`no address for ${hostname}`), { code: 'ENOTFOUND' }), '', 4);
		}
		if (options.all) {
			const all = addresses.map((address) => ({ address, family: 4 }));
			return (callback as unknown as (error: null, addresses: { address: string; family: number }[]) => void)(
				null,
				all,
			);
		}
		callback(null, addresses[0], 4);
	});
};

export const publicHealthProbe: HealthProbe = (url, timeoutMs, signal) =>
	new Promise((resolve, reject) => {
		// The deadline covers DNS and connect too, not only socket idle time.
		const deadline = AbortSignal.timeout(timeoutMs);
		const request = get(
			url,
			{ lookup: publicLookup, signal: signal ? AbortSignal.any([signal, deadline]) : deadline },
			(response) => {
				response.resume();
				resolve(response.statusCode ?? 0);
			},
		);
		request.on('error', reject);
	});
