/**
 * useDetailController — listing detail fetch + LRU cache + prefetch
 *
 * Owns the detail state for a single vehicle. Uses app.callServerTool()
 * from the MCP Apps SDK to call get_inventory_listing.
 *
 * React compiler handles memoization — no manual useCallback/useMemo.
 */

import { useEffect, useRef, useState } from 'react';
import { useMCPApp } from '../../shared/hooks/use-mcp-app.js';
import type { InventoryAppConfig } from '../config/app.js';
import type { InventoryListingDetail } from '../types/inventory.js';
import { extractStructuredContent } from '../utils/extract.js';
import type { FormatterOptions } from '../utils/formatters.js';
import { normalizeListingPayload } from '../utils/normalizeListing.js';

/* ============================================
   LRU Cache
   ============================================ */

const MAX_CACHE_ENTRIES = 48;

type CacheEntry = {
	detail: InventoryListingDetail;
	accessedAt: number;
};

function createLRUCache() {
	const cache = new Map<string, CacheEntry>();

	function get(key: string): InventoryListingDetail | undefined {
		const entry = cache.get(key);
		if (!entry) return undefined;
		entry.accessedAt = Date.now();
		return entry.detail;
	}

	function set(key: string, detail: InventoryListingDetail) {
		if (cache.size >= MAX_CACHE_ENTRIES) {
			let oldestKey: string | undefined;
			let oldestTime = Infinity;
			for (const [k, v] of cache) {
				if (v.accessedAt < oldestTime) {
					oldestTime = v.accessedAt;
					oldestKey = k;
				}
			}
			if (oldestKey) cache.delete(oldestKey);
		}
		cache.set(key, { detail, accessedAt: Date.now() });
	}

	function clear() {
		cache.clear();
	}

	return { get, set, clear };
}

/* ============================================
   Hook
   ============================================ */

export type DetailState = {
	vehicleKey: string | null;
	detail: InventoryListingDetail | null;
	loading: boolean;
	error: string | null;
};

const MAX_CONCURRENT_PREFETCH = 2;

export function useDetailController(config: InventoryAppConfig) {
	const { app } = useMCPApp();
	const cacheRef = useRef(createLRUCache());
	const cacheGenerationRef = useRef(0);
	const requestIdRef = useRef(0);
	const activePrefetchCountRef = useRef(0);
	const inflightRequestsRef = useRef(new Map<string, Promise<InventoryListingDetail | null>>());
	const prefetchQueueRef = useRef<string[]>([]);

	const formatterOptions: FormatterOptions = config.formatter;

	const [detailState, setDetailState] = useState<DetailState>({
		vehicleKey: null,
		detail: null,
		loading: false,
		error: null,
	});

	async function fetchListing(vehicleKey: string): Promise<InventoryListingDetail | null> {
		if (!app) return null;

		const cached = cacheRef.current.get(vehicleKey);
		if (cached) return cached;

		const inflightRequest = inflightRequestsRef.current.get(vehicleKey);
		if (inflightRequest) return inflightRequest;

		const cacheGeneration = cacheGenerationRef.current;
		let request: Promise<InventoryListingDetail | null> | undefined;
		request = (async () => {
			try {
				const result = await app.callServerTool({
					name: config.tools.listing,
					arguments: { vehicleKey },
				});

				const structured = extractStructuredContent(result);
				const detail = normalizeListingPayload(structured, {
					fallbackBrand: config.brand.name,
					formatterOptions,
				});

				if (detail && cacheGenerationRef.current === cacheGeneration) {
					cacheRef.current.set(vehicleKey, detail);
				}

				return detail;
			} catch {
				return null;
			} finally {
				if (request && inflightRequestsRef.current.get(vehicleKey) === request) {
					inflightRequestsRef.current.delete(vehicleKey);
				}
			}
		})();

		inflightRequestsRef.current.set(vehicleKey, request);
		return request;
	}

	async function loadDetail(vehicleKey: string) {
		const requestId = ++requestIdRef.current;

		const cached = cacheRef.current.get(vehicleKey);
		if (cached) {
			setDetailState({
				vehicleKey,
				detail: cached,
				loading: false,
				error: null,
			});
			return;
		}

		setDetailState((prev) => ({
			vehicleKey,
			detail: prev.detail,
			loading: true,
			error: null,
		}));

		try {
			const detail = await fetchListing(vehicleKey);

			if (requestIdRef.current !== requestId) return;

			if (detail) {
				setDetailState({ vehicleKey, detail, loading: false, error: null });
			} else {
				setDetailState({
					vehicleKey,
					detail: null,
					loading: false,
					error: 'Could not load vehicle details.',
				});
			}
		} catch {
			if (requestIdRef.current !== requestId) return;
			setDetailState({
				vehicleKey,
				detail: null,
				loading: false,
				error: 'Could not load vehicle details.',
			});
		}
	}

	function clearDetail() {
		++requestIdRef.current;
		setDetailState((prev) => {
			if (prev.vehicleKey === null && prev.detail === null && !prev.loading && prev.error === null) {
				return prev;
			}
			return { vehicleKey: null, detail: null, loading: false, error: null };
		});
	}

	function prefetch(vehicleKeys: string[]) {
		const toFetch = vehicleKeys.filter((key) => !cacheRef.current.get(key) && !inflightRequestsRef.current.has(key));
		prefetchQueueRef.current = toFetch;

		const runNext = () => {
			if (activePrefetchCountRef.current >= MAX_CONCURRENT_PREFETCH) return;
			const next = prefetchQueueRef.current.shift();
			if (!next) return;

			activePrefetchCountRef.current += 1;
			fetchListing(next).finally(() => {
				activePrefetchCountRef.current -= 1;
				runNext();
			});
			runNext();
		};

		runNext();
	}

	function invalidateCache() {
		cacheGenerationRef.current += 1;
		requestIdRef.current += 1;
		cacheRef.current.clear();
		inflightRequestsRef.current.clear();
		prefetchQueueRef.current = [];
	}

	// Cancel inflight on unmount
	useEffect(() => {
		return () => {
			requestIdRef.current++;
			prefetchQueueRef.current = [];
		};
	}, []);

	return {
		detailState,
		loadDetail,
		clearDetail,
		prefetch,
		invalidateCache,
	};
}
