import { ChevronLeft, ChevronRight } from 'lucide-react';
import { type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';

export function ScrollRail({
	itemCount,
	children,
	initialScrollLeft = 0,
	onPositionChange,
}: {
	itemCount: number;
	children: ReactNode;
	initialScrollLeft?: number;
	onPositionChange?: (left: number) => void;
}) {
	const intl = useIntl();
	const railRef = useRef<HTMLUListElement>(null);
	const [position, setPosition] = useState({
		first: 1,
		last: 1,
		previous: false,
		next: false,
	});
	const report = useCallback(() => {
		const rail = railRef.current;
		if (!rail || rail.clientWidth === 0) return;
		const bounds = rail.getBoundingClientRect();
		const children = Array.from(rail.children) as HTMLElement[];
		const visible = children.flatMap((child, index) => {
			const box = child.getBoundingClientRect();
			return Math.min(box.right, bounds.right) - Math.max(box.left, bounds.left) >= box.width * 0.5 ? [index + 1] : [];
		});
		setPosition({
			first: visible[0] ?? 0,
			last: visible.at(-1) ?? 0,
			previous: rail.scrollLeft > 4,
			next: rail.scrollWidth - rail.clientWidth - rail.scrollLeft > 4,
		});
		onPositionChange?.(rail.scrollLeft);
	}, [onPositionChange]);
	// Restore after details, and recompute using the actual rail container rather than the host window.
	// biome-ignore lint/correctness/useExhaustiveDependencies: count refreshes children; initial position is only used when mounting
	useLayoutEffect(() => {
		const rail = railRef.current;
		if (!rail) return;
		rail.scrollLeft = initialScrollLeft;
		report();
		const observer = new ResizeObserver(report);
		observer.observe(rail);
		return () => observer.disconnect();
	}, [itemCount, report]);
	function move(direction: number) {
		const rail = railRef.current;
		const child = rail?.firstElementChild;
		if (!rail || !child) return;
		rail.scrollBy({
			left: direction * (child.getBoundingClientRect().width + 16),
			behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
		});
	}
	return (
		<div>
			<ul
				ref={railRef}
				className="inventory-rail"
				onScroll={report}
				aria-label={intl.formatMessage({ id: 'inventory.browser.results' })}
			>
				{children}
			</ul>
			<div className="inventory-pagination">
				<span aria-live="polite">
					{intl.formatMessage(
						{ id: 'inventory.scroll.showingRange' },
						{
							first: position.first,
							last: Math.min(position.last, itemCount),
							total: itemCount,
						},
					)}
				</span>
				<nav
					aria-label={intl.formatMessage({
						id: 'inventory.scroll.paginationAria',
					})}
				>
					<button
						type="button"
						onClick={() => move(-1)}
						disabled={!position.previous}
						aria-label={intl.formatMessage({
							id: 'inventory.scroll.previousVehicles',
						})}
					>
						<ChevronLeft size={18} aria-hidden />
					</button>
					<span>{intl.formatMessage({ id: 'inventory.browser.scrollHint' })}</span>
					<button
						type="button"
						onClick={() => move(1)}
						disabled={!position.next}
						aria-label={intl.formatMessage({
							id: 'inventory.scroll.nextVehicles',
						})}
					>
						<ChevronRight size={18} aria-hidden />
					</button>
				</nav>
			</div>
		</div>
	);
}
