/**
 * useSearchController — decomposed from useInventoryController
 *
 * Owns search state, filters, and runSearch() while preserving the requested search scope.
 * Uses app.callServerTool() from the MCP Apps SDK instead of bridge.callTool().
 * Detail state (selected vehicle, detail cache, prefetch) lives in useDetailController.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { useMCPApp } from '../../shared/hooks/use-mcp-app.js';
import { useToolInput, useToolOutput, useToolResponseMetadata } from '../../shared/hooks/use-tool-output.js';
import type { InventoryAppConfig } from '../config/app.js';
import {
	extractStructuredContent,
	extractToolErrorMessage,
	hasSearchPayload,
	requireSearchPayload,
} from '../utils/extract.js';
import type { FormatterOptions } from '../utils/formatters.js';

import { normalizeSearchInput, normalizeSearchPayload, normalizeUserLocation } from '../utils/normalizeSearch.js';

import { type SearchOverrides, updateSearchRequest } from '../utils/search-request.js';

/* ============================================
   Types
   ============================================ */

type SearchInputState = ReturnType<typeof normalizeSearchInput>;
type SearchState = ReturnType<typeof normalizeSearchPayload>;

type InitialLoadState = 'loading' | 'ready' | 'error';

/* ============================================
   Hook
   ============================================ */

export function useSearchController(config: InventoryAppConfig) {
	const intl = useIntl();
	const { app } = useMCPApp();
	const toolInput = useToolInput();
	const toolOutput = useToolOutput();
	const toolResponseMetadata = useToolResponseMetadata();

	const formatterOptions: FormatterOptions = useMemo(() => config.formatter, [config.formatter]);

	// Normalize host-provided data
	const hostSearchState = useMemo(
		() =>
			normalizeSearchPayload(extractStructuredContent(toolOutput), {
				fallbackBrand: config.brand.name,
				formatterOptions,
			}),
		[config.brand.name, formatterOptions, toolOutput],
	);
	const hostSearchInput = useMemo(
		() => normalizeSearchInput(toolInput, extractStructuredContent(toolOutput)),
		[toolInput, toolOutput],
	);
	const hostUserLocation = useMemo(() => normalizeUserLocation(toolResponseMetadata), [toolResponseMetadata]);
	const hostToolErrorMessage = useMemo(() => extractToolErrorMessage(toolOutput), [toolOutput]);
	const structuredToolOutput = useMemo(() => extractStructuredContent(toolOutput), [toolOutput]);
	const hostSearchPayloadAvailable = useMemo(() => hasSearchPayload(structuredToolOutput), [structuredToolOutput]);
	const hasHostPayload = useMemo(
		() => hostToolErrorMessage != null || hasSearchPayload(structuredToolOutput),
		[hostToolErrorMessage, structuredToolOutput],
	);

	// State
	const [searchState, setSearchState] = useState<SearchState>(hostSearchState);
	const [searchInput, setSearchInput] = useState<SearchInputState>(hostSearchInput);
	const [searchLoading, setSearchLoading] = useState(false);
	const [searchError, setSearchError] = useState<string | null>(null);
	const [searchGeneration, setSearchGeneration] = useState(0);
	const [initialLoadState, setInitialLoadState] = useState<InitialLoadState>(() => {
		if (!hasHostPayload) return 'loading';
		return hostToolErrorMessage ? 'error' : 'ready';
	});
	const [initialLoadError, setInitialLoadError] = useState<string | null>(() => hostToolErrorMessage);

	const searchInputRef = useRef<SearchInputState>(hostSearchInput);
	const searchRequestIdRef = useRef(0);
	const lastAttemptRef = useRef<{
		request: import('../types/inventory.js').SearchInput;
		append?: boolean;
	} | null>(null);
	const searchLoadingRef = useRef(false);
	const lastHostToolOutputRef = useRef(toolOutput);
	const attemptedLocationBootstrapRef = useRef(false);

	// Sync host search data into state
	useEffect(() => {
		const toolOutputChanged = lastHostToolOutputRef.current !== toolOutput;
		lastHostToolOutputRef.current = toolOutput;

		if (!hostSearchPayloadAvailable && !hostToolErrorMessage) {
			return;
		}

		if (hasHostPayload) {
			setInitialLoadState(hostToolErrorMessage ? 'error' : 'ready');
			setInitialLoadError(hostToolErrorMessage);
		} else {
			setInitialLoadState('loading');
			setInitialLoadError(null);
		}

		if (hostSearchPayloadAvailable) {
			setSearchState(hostSearchState);
			if (toolOutputChanged) {
				setSearchGeneration((current) => current + 1);
			}
			setSearchLoading(false);
			setSearchError(hostToolErrorMessage);
		}

		if (toolOutputChanged && hostSearchPayloadAvailable) {
			// A new model search supersedes pending widget calls, including an unfiltered {} request.
			searchRequestIdRef.current += 1;
			lastAttemptRef.current = null;
			searchLoadingRef.current = false;
			setSearchInput(hostSearchInput);
			searchInputRef.current = hostSearchInput;
		}
	}, [hasHostPayload, hostSearchInput, hostSearchPayloadAvailable, hostSearchState, hostToolErrorMessage, toolOutput]);

	useEffect(() => {
		searchInputRef.current = searchInput;
	}, [searchInput]);

	// Core search function
	const runSearch = useCallback(
		async (
			overrides: SearchOverrides,
			options?: {
				initial?: boolean;
				append?: boolean;
				request?: import('../types/inventory.js').SearchInput;
			},
		) => {
			if (!app) return;

			const requestId = ++searchRequestIdRef.current;
			const currentInput = searchInputRef.current;
			const intended = options?.request ?? updateSearchRequest(currentInput.request, overrides);
			const request = {
				...intended,
				offset: options?.append ? intended.offset : 0,
			};
			lastAttemptRef.current = { request, append: options?.append };
			searchLoadingRef.current = true;

			setSearchError(null);
			setSearchLoading(true);

			try {
				const result = await app.callServerTool({
					name: config.tools.search,
					arguments: request,
					// Keep host estimates as metadata so the server can prefer the account ZIP.
					_meta:
						hostUserLocation.latitude != null && hostUserLocation.longitude != null
							? {
									'openai/userLocation': {
										latitude: hostUserLocation.latitude,
										longitude: hostUserLocation.longitude,
									},
								}
							: undefined,
				});
				const payload = requireSearchPayload(
					result,
					intl.formatMessage({
						id: 'inventory.search.error.refresh',
						defaultMessage: 'Could not refresh results. Try adjusting your search.',
					}),
				);
				const searchResult = normalizeSearchPayload(payload, {
					fallbackBrand: config.brand.name,
					formatterOptions,
				});

				if (searchRequestIdRef.current !== requestId) {
					return;
				}

				const nextInput = normalizeSearchInput(options?.append ? { ...request, offset: 0 } : request, payload);
				setSearchInput(nextInput);
				searchInputRef.current = nextInput;

				if (options?.initial) {
					setInitialLoadState('ready');
					setInitialLoadError(null);
				}

				if (!options?.append) setSearchGeneration((current) => current + 1);
				setSearchState((previous) =>
					options?.append
						? {
								meta: searchResult.meta,
								vehicles: [
									...previous.vehicles,
									...searchResult.vehicles.filter(
										(vehicle) => !previous.vehicles.some((existing) => existing.vehicleKey === vehicle.vehicleKey),
									),
								],
							}
						: searchResult,
				);
				lastAttemptRef.current = null;
			} catch (error) {
				if (searchRequestIdRef.current !== requestId) {
					return;
				}
				const message =
					error instanceof Error
						? error.message
						: intl.formatMessage({
								id: 'inventory.search.error.refresh',
								defaultMessage: 'Could not refresh results. Try adjusting your search.',
							});
				setSearchError(message);
				if (options?.initial) {
					setInitialLoadState('error');
					setInitialLoadError(message);
				}
			} finally {
				if (searchRequestIdRef.current === requestId) {
					setSearchLoading(false);
					searchLoadingRef.current = false;
				}
			}
		},
		[
			app,
			config.brand.name,
			config.tools.search,
			formatterOptions,
			intl,
			hostUserLocation.latitude,
			hostUserLocation.longitude,
		],
	);

	const retrySearch = useCallback(() => {
		const attempt = lastAttemptRef.current;
		if (attempt && !searchLoadingRef.current) void runSearch({}, attempt);
	}, [runSearch]);
	const loadMore = useCallback(() => {
		const pagination = searchState.meta.pagination;
		if (searchLoadingRef.current || !pagination?.hasMore || pagination.nextOffset == null) return;
		void runSearch(
			{},
			{
				request: {
					...searchInputRef.current.request,
					offset: pagination.nextOffset,
					limit: pagination.limit,
				},
				append: true,
			},
		);
	}, [runSearch, searchState.meta.pagination]);

	// Auto-bootstrap from host user location when no host payload
	useEffect(() => {
		if (hasHostPayload || attemptedLocationBootstrapRef.current) {
			return;
		}

		if (hostUserLocation.latitude == null || hostUserLocation.longitude == null) {
			return;
		}

		attemptedLocationBootstrapRef.current = true;
		void runSearch({}, { initial: true });
	}, [hasHostPayload, hostUserLocation.latitude, hostUserLocation.longitude, runSearch]);

	// Retry initial load
	const retryInitialLoad = useCallback(async () => {
		setInitialLoadState('loading');
		setInitialLoadError(null);
		await runSearch({}, { initial: true });
	}, [runSearch]);

	// The rail renders the returned recommendation set; keep the heading aligned with visible cards.
	const displayCount = searchState.vehicles.length;
	const resultsHeading = intl.formatMessage(
		{
			id: 'inventory.resultsHeading.recommended',
			defaultMessage: '{count} recommended vehicle{count !== 1 ? "s" : ""}',
		},
		{ count: displayCount },
	);

	// Intro label
	const introLabel = useMemo(() => {
		if (!searchInput.zipCode) return undefined;

		if (searchInput.model) {
			return intl.formatMessage(
				{
					id: 'inventory.search.intro.modelZip',
					defaultMessage: 'Here are {model} listings based on the {zipCode} ZIP code.',
				},
				{ model: searchInput.model, zipCode: searchInput.zipCode },
			);
		}

		return intl.formatMessage(
			{
				id: 'inventory.search.intro.zipOnly',
				defaultMessage: 'Here are listings based on the {zipCode} ZIP code.',
			},
			{ zipCode: searchInput.zipCode },
		);
	}, [intl, searchInput.model, searchInput.zipCode]);

	return {
		searchState,
		searchInput,
		searchLoading,
		searchError,
		initialLoadState,
		initialLoadError,
		resultsHeading,
		introLabel,
		searchGeneration,
		runSearch,
		retryInitialLoad,
		retrySearch,
		loadMore,
	};
}
