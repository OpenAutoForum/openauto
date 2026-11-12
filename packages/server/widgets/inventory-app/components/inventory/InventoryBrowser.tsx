import { ChevronDown, Grid2X2, Info, List } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import { useIntl } from 'react-intl';
import { WidgetShell } from '../../../shared/components/WidgetShell.js';
import type { InventorySearchMeta, InventoryVehicleSummary, SearchInput } from '../../types/inventory.js';
import { browserCopy } from '../../utils/browser-copy.js';
import { EmptyState } from './EmptyState.js';
import { InventoryHighlightsNotice } from './InventoryBadges.js';
import { InventoryComparison } from './InventoryComparison.js';
import { InventoryFilters } from './InventoryFilters.js';
import { InventoryResults } from './InventoryResults.js';
import { hasInventorySnapshotNotice, InventorySnapshotNotice } from './InventorySnapshotNotice.js';

export function InventoryBrowser({
	brand,
	currencyCode,
	searchState,
	request,
	introLabel,
	searchLoading,
	searchError,
	generation,
	layout,
	onLayoutChange,
	page,
	onPageChange,
	scrollLeft,
	onScrollPosition,
	onView,
	onRequestChange,
	onRetry,
	onLoadMore,
	compared = [],
	onCompare,
	onRemoveCompared,
	onAsk,
	onAskCompared,
	chatError,
	comparisonOpen,
	onComparisonOpenChange,
}: {
	brand: { id: string; name: string };
	currencyCode: string;
	searchState: {
		meta: InventorySearchMeta;
		vehicles: InventoryVehicleSummary[];
	};
	request: SearchInput;
	introLabel?: string;
	searchLoading: boolean;
	searchError: string | null;
	generation: number;
	layout: 'gallery' | 'list';
	onLayoutChange: (layout: 'gallery' | 'list') => void;
	page: number;
	onPageChange: (page: number) => void;
	scrollLeft: number;
	onScrollPosition: (left: number) => void;
	onView: (key: string) => void;
	onRequestChange: (request: SearchInput) => void;
	onRetry?: () => void;
	onLoadMore?: () => void;
	compared?: InventoryVehicleSummary[];
	onCompare?: (vehicle: InventoryVehicleSummary) => void;
	onRemoveCompared?: (key: string) => void;
	onAsk?: (vehicle: InventoryVehicleSummary) => void;
	onAskCompared?: () => void;
	chatError?: string | null;
	comparisonOpen?: boolean;
	onComparisonOpenChange?: (open: boolean) => void;
}) {
	const intl = useIntl();
	const showSnapshotNotice = hasInventorySnapshotNotice();
	const text = browserCopy(intl.locale);
	const vehicles = searchState.vehicles;
	const hasResults = vehicles.length > 0;
	const totalCount = searchState.meta.total ?? vehicles.length;
	const resultsRoot = useRef<HTMLDivElement>(null);
	const loadFrom = useRef<number | null>(null);
	useLayoutEffect(() => {
		const index = loadFrom.current;
		if (index == null || searchLoading) return;
		if (searchError) {
			loadFrom.current = null;
			return;
		}
		// Reveal the new batch first. Focus only after that page has committed to the DOM.
		if (layout === 'list' && index >= (page + 1) * 6 && vehicles.length > index) {
			onPageChange(Math.floor(index / 6));
			return;
		}
		const button = resultsRoot.current?.querySelectorAll<HTMLButtonElement>('.inventory-view button')[index];
		const target = button ?? resultsRoot.current?.querySelector<HTMLHeadingElement>('h1');
		target?.focus();
		target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		loadFrom.current = null;
	}, [vehicles.length, searchLoading, searchError, layout, page, onPageChange]);

	return (
		<WidgetShell className="inventory-browser">
			<div ref={resultsRoot} aria-busy={searchLoading}>
				<div className="inventory-identity">
					<strong>{brand.name}</strong>
					<span aria-hidden="true">·</span>
					<span>{intl.formatMessage({ id: 'inventory.browser.identity' })}</span>
				</div>
				<div className="inventory-browser-header">
					<div>
						<h1 tabIndex={-1} aria-live="polite">
							{text.found(totalCount)}
						</h1>
						<p>
							{text.loaded(vehicles.length)}
							{introLabel ? ` · ${introLabel}` : ''}
						</p>
					</div>
					<fieldset className="inventory-layout" aria-label={intl.formatMessage({ id: 'inventory.browser.layout' })}>
						<button type="button" aria-pressed={layout === 'gallery'} onClick={() => onLayoutChange('gallery')}>
							<Grid2X2 size={16} aria-hidden />
							{intl.formatMessage({ id: 'inventory.browser.gallery' })}
						</button>
						<button type="button" aria-pressed={layout === 'list'} onClick={() => onLayoutChange('list')}>
							<List size={16} aria-hidden />
							{intl.formatMessage({ id: 'inventory.browser.list' })}
						</button>
					</fieldset>
				</div>
				<InventoryFilters
					request={request}
					available={searchState.meta.availableFilters}
					disabled={searchLoading}
					currencyCode={searchState.meta.availableFilters?.priceRange.currencyCode ?? currencyCode}
					onChange={onRequestChange}
				/>
				{searchError && (
					<p role="alert" className="mb-3 text-sm text-danger">
						{text.failed}
						{onRetry && (
							<button type="button" className="inventory-control" disabled={searchLoading} onClick={onRetry}>
								{text.retry}
							</button>
						)}
					</p>
				)}
				<output className="mb-2 block text-sm text-secondary">
					{searchLoading ? intl.formatMessage({ id: 'inventory.loading.update' }) : null}
				</output>
				{chatError && !comparisonOpen && <p role="alert">{chatError}</p>}
				{onRemoveCompared && (
					<InventoryComparison
						selected={compared}
						open={comparisonOpen}
						onOpenChange={onComparisonOpenChange}
						chatError={chatError}
						currentKeys={new Set(vehicles.map((v) => v.vehicleKey))}
						onRemove={onRemoveCompared}
						onAsk={onAskCompared}
					/>
				)}
				{hasResults ? (
					<InventoryResults
						key={generation}
						vehicles={vehicles}
						fallbackBrand={brand.name}
						layout={layout}
						page={page}
						onPageChange={onPageChange}
						scrollLeft={scrollLeft}
						onScrollPosition={onScrollPosition}
						onView={onView}
						selectedKeys={compared.map((v) => v.vehicleKey)}
						onCompare={onCompare}
						onAsk={onAsk}
					/>
				) : (
					<EmptyState
						brandName={brand.name || undefined}
						request={request}
						onRequestChange={onRequestChange}
						disabled={searchLoading}
					/>
				)}
				{searchState.meta.pagination?.hasMore &&
					onLoadMore &&
					(layout === 'gallery' || (page + 1) * 6 >= vehicles.length) && (
						<button
							type="button"
							className="inventory-control inventory-show-more"
							disabled={searchLoading}
							onClick={() => {
								loadFrom.current = vehicles.length;
								onLoadMore();
							}}
						>
							{text.loadMore}
						</button>
					)}
			</div>
			{(showSnapshotNotice || searchState.meta.highlightsAreSimulated) && (
				<details className="inventory-notices">
					<summary>
						<Info size={16} aria-hidden />
						{intl.formatMessage({ id: 'inventory.browser.demoNotice' })}
						<ChevronDown size={14} aria-hidden />
					</summary>
					{showSnapshotNotice && <InventorySnapshotNotice />}
					{searchState.meta.highlightsAreSimulated && <InventoryHighlightsNotice />}
				</details>
			)}
		</WidgetShell>
	);
}
