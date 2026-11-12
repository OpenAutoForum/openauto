import { useLayoutEffect, useRef } from 'react';
import { useIntl } from 'react-intl';
import type { InventoryVehicleSummary } from '../../types/inventory.js';
import { browserCopy } from '../../utils/browser-copy.js';
import { ScrollRail } from './ScrollRail.js';
import { VehicleCard } from './VehicleCard.js';

export function InventoryResults({
	vehicles,
	fallbackBrand,
	layout,
	page,
	onPageChange,
	scrollLeft,
	onScrollPosition,
	onView,
	selectedKeys = [],
	onCompare,
	onAsk,
}: {
	vehicles: InventoryVehicleSummary[];
	fallbackBrand: string;
	layout: 'gallery' | 'list';
	page: number;
	onPageChange: (page: number) => void;
	scrollLeft: number;
	onScrollPosition: (left: number) => void;
	onView: (key: string) => void;
	selectedKeys?: string[];
	onCompare?: (vehicle: InventoryVehicleSummary) => void;
	onAsk?: (vehicle: InventoryVehicleSummary) => void;
}) {
	const intl = useIntl();
	const text = browserCopy(intl.locale);
	const results = useRef<HTMLDivElement>(null);
	const revealFrom = useRef<number | null>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: page commits the newly revealed batch before focus is moved
	useLayoutEffect(() => {
		if (revealFrom.current == null) return;
		const button = results.current?.querySelectorAll<HTMLButtonElement>('.inventory-list .inventory-view button')[
			revealFrom.current
		];
		if (button) {
			button.focus();
			revealFrom.current = null;
		}
	}, [page]);
	// A list grows in useful batches rather than pages of two rows. Its extent lives in the app.
	const visibleCount = Math.max(6, (page + 1) * 6);
	const card = (vehicle: InventoryVehicleSummary) => (
		<VehicleCard
			vehicle={vehicle}
			fallbackBrand={fallbackBrand}
			loading={false}
			selected={false}
			layout={layout}
			onView={() => onView(vehicle.vehicleKey)}
			compared={selectedKeys.includes(vehicle.vehicleKey)}
			comparisonDisabled={selectedKeys.length >= 3}
			onCompare={onCompare ? () => onCompare(vehicle) : undefined}
			onAsk={onAsk ? () => onAsk(vehicle) : undefined}
		/>
	);
	return (
		<div ref={results}>
			{layout === 'gallery' ? (
				<ScrollRail itemCount={vehicles.length} initialScrollLeft={scrollLeft} onPositionChange={onScrollPosition}>
					{vehicles.map((vehicle) => (
						<li key={vehicle.vehicleKey}>{card(vehicle)}</li>
					))}
				</ScrollRail>
			) : (
				<>
					<ul className="inventory-list" aria-label={intl.formatMessage({ id: 'inventory.browser.results' })}>
						{vehicles.slice(0, visibleCount).map((vehicle) => (
							<li key={vehicle.vehicleKey}>{card(vehicle)}</li>
						))}
					</ul>
					{visibleCount < vehicles.length && (
						<button
							type="button"
							className="inventory-control inventory-show-more"
							onClick={() => {
								revealFrom.current = visibleCount;
								onPageChange(page + 1);
							}}
						>
							{text.moreLocal}
						</button>
					)}
				</>
			)}
		</div>
	);
}
