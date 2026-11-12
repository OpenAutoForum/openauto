import '../shared/main.css';

import type { CompareProductsOutput } from '@openauto/standards/comparison/operations';
import { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { cn, MCPAppProvider, useToolOutput, WidgetEmptyState, WidgetLoadingState, WidgetShell } from '../shared';
import { IntlWrapper } from '../shared/i18n/IntlWrapper.js';
import { VehicleCard } from './components/VehicleCard';
import { useComparisonCopy } from './copy.js';

const GAP = 12; // gap-3 in px
const CARDS_VISIBLE = 3;

function ProductComparisonContent() {
	const { text } = useComparisonCopy();
	const output =
		useToolOutput<CompareProductsOutput>() ??
		((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV
			? (
					window as Window & {
						__PRODUCT_COMPARISON_DEV_OUTPUT__?: CompareProductsOutput;
					}
				).__PRODUCT_COMPARISON_DEV_OUTPUT__
			: undefined);
	const [atStart, setAtStart] = useState(true);
	const [atEnd, setAtEnd] = useState(false);
	const scrollRef = useRef<HTMLDivElement>(null);

	if (!output) {
		return <WidgetLoadingState description={text.loading} />;
	}

	if (!output.vehicles || output.vehicles.length === 0) {
		return <WidgetEmptyState title={text.empty} description={text.select} />;
	}

	const { vehicles, categories, focusCategories } = output;
	const count = vehicles.length;
	const isPaginated = count > 3;

	const gridClass = cn('grid gap-3', count === 2 && 'grid-cols-2', count === 3 && 'grid-cols-3');

	function scrollBy(direction: 'prev' | 'next') {
		const el = scrollRef.current;
		if (!el) return;
		const cardWidth = Math.floor((el.clientWidth - GAP * (CARDS_VISIBLE - 1)) / CARDS_VISIBLE);
		el.scrollBy({
			left: direction === 'next' ? cardWidth + GAP : -(cardWidth + GAP),
			behavior: 'smooth',
		});
	}

	function handleScroll() {
		const el = scrollRef.current;
		if (!el) return;
		setAtStart(el.scrollLeft <= 0);
		setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
	}

	return (
		<WidgetShell className="p-4">
			<div className="mb-4">
				<h2 className="heading-sm">{`${count} ${count === 1 ? text.vehicle : text.vehicles}`}</h2>
				<p className="text-sm text-secondary mt-1">{text.subtitle}</p>
			</div>

			{isPaginated ? (
				<div className="relative">
					{/* Scroll track */}
					<div ref={scrollRef} onScroll={handleScroll} className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin">
						{vehicles.map((vehicle) => (
							<VehicleCard
								key={vehicle.vehicleId}
								vehicle={vehicle}
								categories={categories}
								focusCategories={focusCategories}
								className="flex-none min-w-0"
								style={{
									width: `calc((100% - ${GAP * (CARDS_VISIBLE - 1)}px) / ${CARDS_VISIBLE})`,
								}}
							/>
						))}
					</div>

					{/* Left arrow */}
					<button
						type="button"
						aria-label={text.left}
						disabled={atStart}
						onClick={() => scrollBy('prev')}
						className="absolute left-0 top-1/2 -translate-y-1/2 z-10 flex items-center justify-center w-9 h-9 rounded-full bg-surface-inverse text-inverse shadow-md opacity-80 disabled:opacity-0 hover:opacity-100 transition-all text-2xl"
					>
						‹
					</button>

					{/* Right arrow */}
					<button
						type="button"
						aria-label={text.right}
						disabled={atEnd}
						onClick={() => scrollBy('next')}
						className="absolute right-0 top-1/2 -translate-y-1/2 z-10 flex items-center justify-center w-9 h-9 rounded-full bg-surface-inverse text-inverse shadow-md opacity-80 disabled:opacity-0 hover:opacity-100 transition-all text-2xl"
					>
						›
					</button>
				</div>
			) : (
				<div className={gridClass}>
					{vehicles.map((vehicle) => (
						<VehicleCard
							key={vehicle.vehicleId}
							vehicle={vehicle}
							categories={categories}
							focusCategories={focusCategories}
							className="w-full min-w-0"
						/>
					))}
				</div>
			)}
		</WidgetShell>
	);
}

function ProductComparisonWidget() {
	return (
		<MCPAppProvider name="product-comparison">
			<IntlWrapper>
				<ProductComparisonContent />
			</IntlWrapper>
		</MCPAppProvider>
	);
}

const rootElement = document.getElementById('root');
if (rootElement) {
	createRoot(rootElement).render(
		<StrictMode>
			<ProductComparisonWidget />
		</StrictMode>,
	);
}
