/**
 * InventoryApp — search grid + detail panel + contact flow
 *
 * Coordinates two view families via hash-based routing:
 * - list: search results rail
 * - detail/contact: full-viewport vehicle flow
 */

import type { McpUiHostContext } from '@modelcontextprotocol/ext-apps';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { Button } from '../../shared/components/ui/Button.js';
import { WidgetShell } from '../../shared/components/WidgetShell.js';
import { WidgetLoadingState } from '../../shared/components/WidgetState.js';
import { useMCPApp } from '../../shared/hooks/use-mcp-app.js';
import { VehicleDetailsView } from '../components/details/VehicleDetailsView.js';
import { InventoryBrowser } from '../components/inventory/InventoryBrowser.js';
import { resolveInventoryAppConfig } from '../config/app.js';
import { useHideOpenInAppButton } from '../hooks/use-hide-open-in-app-button.js';
import { useDetailController } from '../hooks/useDetailController.js';
import { useInventoryCoordinator } from '../hooks/useInventoryCoordinator.js';
import { useSearchController } from '../hooks/useSearchController.js';
import { useWidgetNavigation } from '../hooks/useWidgetNavigation.js';
import type { InventoryVehicleSummary } from '../types/inventory.js';
import { browserCopy } from '../utils/browser-copy.js';

/** Resolve display mode from MCP hostContext with window.openai fallback. */
function getDisplayMode(ctx: McpUiHostContext | undefined): 'inline' | 'fullscreen' | 'pip' | undefined {
	return ctx?.displayMode ?? window.openai?.displayMode;
}

function isSafeHttpUrl(url: string) {
	try {
		const parsed = new URL(url);
		return parsed.protocol === 'https:';
	} catch {
		return false;
	}
}

function InventoryAppBody() {
	const config = resolveInventoryAppConfig();
	const intl = useIntl();
	const { app, hostContext } = useMCPApp();
	const { route, navigate } = useWidgetNavigation({ view: 'list' });
	const [layout, setLayout] = useState<'gallery' | 'list'>(() => {
		try {
			return sessionStorage.getItem('inventory-layout') === 'list' ? 'list' : 'gallery';
		} catch {
			return 'gallery';
		}
	});
	const [compared, setCompared] = useState<InventoryVehicleSummary[]>([]);
	const [chatError, setChatError] = useState<string | null>(null);
	const [comparisonOpen, setComparisonOpen] = useState(false);
	const text = browserCopy(intl.locale);
	function changeLayout(next: 'gallery' | 'list') {
		setLayout(next);
		try {
			sessionStorage.setItem('inventory-layout', next);
		} catch {
			/* Storage can be unavailable in embedded hosts. */
		}
	}
	function toggleComparison(vehicle: InventoryVehicleSummary) {
		setCompared((current) =>
			current.some((v) => v.vehicleKey === vehicle.vehicleKey)
				? current.filter((v) => v.vehicleKey !== vehicle.vehicleKey)
				: current.length < 3
					? [...current, vehicle]
					: current,
		);
	}
	async function askInChat(vehicles: InventoryVehicleSummary[]) {
		if (!app) return;
		setChatError(null);
		try {
			const result = await app.sendMessage({
				role: 'user',
				content: [
					{
						type: 'text',
						text: `${vehicles.length > 1 ? text.compareTitle : text.ask}: ${vehicles.map((vehicle) => `${vehicle.modelYear ?? ''} ${vehicle.make ?? ''} ${vehicle.model ?? ''} ${vehicle.trim ?? ''}; ${vehicle.stockNumber ?? ''}; ${vehicle.priceLabel ?? ''}; ${vehicle.dealerName ?? ''}`).join(' | ')}`,
					},
				],
			});
			if (result.isError) throw new Error(text.chatFailed);
			setComparisonOpen(false);
		} catch {
			setChatError(text.chatFailed);
		}
	}
	const [listPage, setListPage] = useState(0);
	const [railPosition, setRailPosition] = useState(0);
	const saveRailPosition = useCallback((left: number) => {
		setRailPosition(left);
	}, []);
	const displayMode = getDisplayMode(hostContext);
	const previousDisplayModeRef = useRef(displayMode);

	// When host transitions from fullscreen → inline, navigate back to list
	useEffect(() => {
		const previousDisplayMode = previousDisplayModeRef.current;

		if (previousDisplayMode === 'fullscreen' && displayMode === 'inline') {
			setComparisonOpen(false);
			if (route.view !== 'list') navigate({ view: 'list' }, { replace: true });
		}

		previousDisplayModeRef.current = displayMode;
	}, [displayMode, navigate, route.view]);

	const {
		searchState,
		searchInput,
		searchLoading,
		searchError,
		initialLoadState,
		initialLoadError,
		introLabel,
		searchGeneration,
		runSearch,
		retryInitialLoad,
		retrySearch,
		loadMore,
	} = useSearchController(config);

	const resolvedCompared = compared.map(
		(vehicle) => searchState.vehicles.find((current) => current.vehicleKey === vehicle.vehicleKey) ?? vehicle,
	);
	const positionGeneration = useRef(searchGeneration);
	useEffect(() => {
		positionGeneration.current = searchGeneration;
		setRailPosition(0);
		setListPage(0);
	}, [searchGeneration]);
	const { detailState, loadDetail, clearDetail, prefetch, invalidateCache } = useDetailController(config);

	const lastViewedKey = useRef<string | null>(null);
	useEffect(() => {
		if (route.view !== 'list') {
			lastViewedKey.current = route.vehicleKey;
			return;
		}
		if (!lastViewedKey.current) return;
		const key = lastViewedKey.current;
		lastViewedKey.current = null;
		const frame = requestAnimationFrame(() => {
			const origin = document.querySelector<HTMLButtonElement>(`[data-vehicle-key="${CSS.escape(key)}"]`);
			origin?.focus({ preventScroll: true });
			if (layout === 'list') origin?.scrollIntoView({ block: 'nearest' });
		});
		return () => cancelAnimationFrame(frame);
	}, [route, layout]);
	const isDetailView = route.view !== 'list';
	const selectedVehicleKey = route.view !== 'list' ? route.vehicleKey : undefined;
	const selectedSummary = selectedVehicleKey
		? (searchState.vehicles.find((v) => v.vehicleKey === selectedVehicleKey) ?? null)
		: null;

	useHideOpenInAppButton();

	useInventoryCoordinator({
		searchState,
		searchInput,
		searchGeneration,
		selectedVehicleKey,
		comparedVehicles: resolvedCompared,
		detailState,
		invalidateDetailCache: invalidateCache,
		loadDetail,
	});

	// The detail view owns selected-vehicle loading; clear stale detail on list.
	useEffect(() => {
		if (!selectedVehicleKey) {
			clearDetail();
		}
	}, [selectedVehicleKey, clearDetail]);

	// Safety net: if the host is fullscreen but we're on the list view (e.g. a
	// late-resolving requestDisplayMode pushed us back into fullscreen after the
	// user already closed the detail), request inline to fix the inconsistency.
	useEffect(() => {
		if (app && route.view === 'list' && displayMode === 'fullscreen' && !comparisonOpen) {
			void app.requestDisplayMode({ mode: 'inline' });
		}
	}, [app, route.view, displayMode, comparisonOpen]);

	// Prefetch first few visible vehicles
	useEffect(() => {
		if (searchState.vehicles.length > 0) {
			const keys = searchState.vehicles.slice(0, 3).map((v) => v.vehicleKey);
			prefetch(keys);
		}
	}, [searchState.vehicles, prefetch]);

	function handleContactDealer() {
		if (selectedVehicleKey) {
			navigate({ view: 'contact', vehicleKey: selectedVehicleKey });
		}
	}

	function handleContactSubmit() {
		if (selectedVehicleKey) {
			navigate({
				view: 'contact-success',
				vehicleKey: selectedVehicleKey,
			});
		}
	}

	// Initial loading state
	if (initialLoadState === 'loading') {
		return (
			<WidgetShell className="p-4">
				<WidgetLoadingState
					description={intl.formatMessage({
						id: 'inventory.loading.initial',
						defaultMessage: 'Searching inventory...',
					})}
				/>
			</WidgetShell>
		);
	}

	// Initial error state
	if (initialLoadState === 'error') {
		return (
			<WidgetShell className="p-4">
				<div className="flex flex-col items-center gap-3 py-12 text-center">
					<p className="text-sm text-secondary">
						{initialLoadError ??
							intl.formatMessage({
								id: 'inventory.error.initial',
								defaultMessage: 'Could not load inventory results.',
							})}
					</p>
					<Button type="button" size="sm" onClick={retryInitialLoad}>
						{intl.formatMessage({
							id: 'common.tryAgain',
							defaultMessage: 'Try Again',
						})}
					</Button>
				</div>
			</WidgetShell>
		);
	}

	const vehicles = searchState.vehicles;

	// Keep found inventory separate from the loaded listing count.
	const totalCount = searchState.meta.total ?? vehicles.length;

	if (isDetailView && selectedVehicleKey) {
		return (
			<VehicleDetailsView
				vehicles={vehicles}
				selectedVehicleKey={selectedVehicleKey}
				totalCount={totalCount}
				fallbackBrand={config.brand.name}
				marketLocale={config.marketLocale ?? config.formatter.locale}
				detailState={detailState}
				selectedVehicleSummary={selectedSummary}
				mode={route.view}
				onSelectVehicle={(key) => navigate({ view: 'details', vehicleKey: key })}
				onLoadDetail={loadDetail}
				onContactDealer={handleContactDealer}
				onContactSubmit={handleContactSubmit}
				onOpenExternal={handleOpenExternal}
				onBackToResults={() => navigate({ view: 'list' })}
				onBackToVehicle={() => navigate({ view: 'details', vehicleKey: selectedVehicleKey })}
			/>
		);
	}

	async function handleOpenExternal(url: string) {
		if (!isSafeHttpUrl(url)) {
			console.warn('[inventory] blocked unsafe external URL', url);
			return;
		}

		if (app) {
			await app.openLink({ url });
		} else {
			window.open(url, '_blank', 'noopener,noreferrer');
		}
	}

	return (
		<InventoryBrowser
			brand={config.brand}
			currencyCode={config.formatter.currencyCode}
			searchState={searchState}
			request={searchInput.request}
			introLabel={introLabel}
			searchLoading={searchLoading}
			searchError={searchError}
			generation={searchGeneration}
			layout={layout}
			onLayoutChange={changeLayout}
			page={positionGeneration.current === searchGeneration ? listPage : 0}
			onPageChange={setListPage}
			scrollLeft={positionGeneration.current === searchGeneration ? railPosition : 0}
			onScrollPosition={saveRailPosition}
			onRetry={retrySearch}
			onLoadMore={loadMore}
			compared={resolvedCompared}
			comparisonOpen={comparisonOpen}
			onComparisonOpenChange={setComparisonOpen}
			onCompare={toggleComparison}
			onRemoveCompared={(key) => setCompared((current) => current.filter((v) => v.vehicleKey !== key))}
			onAsk={
				app
					? (vehicle) => {
							void askInChat([vehicle]);
						}
					: undefined
			}
			onAskCompared={
				app
					? () => {
							void askInChat(resolvedCompared);
						}
					: undefined
			}
			chatError={chatError}
			onRequestChange={(request) => {
				void runSearch({}, { request });
			}}
			onView={(vehicleKey) => navigate({ view: 'details', vehicleKey })}
		/>
	);
}

export default function InventoryApp() {
	return <InventoryAppBody />;
}
