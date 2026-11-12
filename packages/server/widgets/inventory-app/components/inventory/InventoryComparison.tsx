/** biome-ignore-all lint/a11y/noNoninteractiveTabindex: comparison table region must be keyboard scrollable on small displays. */
import { useEffect, useId, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { useMCPAppContext } from '../../../shared/hooks/use-mcp-app.js';
import type { InventoryVehicleSummary } from '../../types/inventory.js';
import { browserCopy } from '../../utils/browser-copy.js';

export function InventoryComparison({
	selected,
	currentKeys,
	onRemove,
	onAsk,
	open,
	onOpenChange,
	chatError,
}: {
	selected: InventoryVehicleSummary[];
	currentKeys: Set<string>;
	onRemove: (key: string) => void;
	onAsk?: () => void;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	chatError?: string | null;
}) {
	const intl = useIntl();
	const text = browserCopy(intl.locale);
	const dialog = useRef<HTMLDialogElement>(null);
	const trigger = useRef<HTMLButtonElement>(null);
	const titleId = useId();
	const context = useMCPAppContext();
	// Standalone previews have no connected host; their dialog opens locally.
	const app = context?.isConnected ? context.app : null;
	const [localOpen, setLocalOpen] = useState(false);
	const isOpen = open ?? localOpen;
	function changeOpen(next: boolean) {
		if (open === undefined) setLocalOpen(next);
		onOpenChange?.(next);
	}
	useEffect(() => {
		const element = dialog.current;
		if (!isOpen) {
			element?.close();
			return;
		}
		let cancelled = false;
		async function showComparison() {
			// Claim fullscreen before showing the modal: inline widgets can be much
			// taller than the visible chat area, centering a native dialog offscreen.
			if (app) {
				try {
					await app.requestDisplayMode({ mode: 'fullscreen' });
				} catch (error) {
					console.warn('[inventory] comparison fullscreen rejected', error);
				}
			}
			if (!cancelled && element?.isConnected && !element.open) element.showModal();
		}
		void showComparison();
		return () => {
			cancelled = true;
		};
	}, [app, isOpen]);
	if (!selected.length) return null;
	return (
		<section className="inventory-comparison" aria-label={text.compareTitle}>
			<p>{text.limit}</p>
			<ul>
				{selected.map((vehicle) => (
					<li key={vehicle.vehicleKey}>
						<span>
							{vehicle.modelYear} {vehicle.make} {vehicle.model} {vehicle.trim} · {vehicle.dealerName}{' '}
							{vehicle.stockNumber && <small>· {vehicle.stockNumber}</small>}
						</span>
						{!currentKeys.has(vehicle.vehicleKey) && <strong>{text.outside}</strong>}
						<button
							type="button"
							aria-label={`${text.remove} ${vehicle.vehicleKey}`}
							onClick={() => onRemove(vehicle.vehicleKey)}
						>
							{text.remove}
						</button>
					</li>
				))}
			</ul>
			<button
				className="inventory-control"
				ref={trigger}
				type="button"
				disabled={selected.length < 2}
				onClick={() => changeOpen(true)}
			>
				{text.compare} ({selected.length}/3)
			</button>
			<dialog
				ref={dialog}
				className="inventory-compare-dialog"
				aria-labelledby={titleId}
				onClose={() => {
					changeOpen(false);
					trigger.current?.focus({ preventScroll: true });
				}}
			>
				<h2 id={titleId}>{text.compareTitle}</h2>
				<button type="button" onClick={() => changeOpen(false)}>
					{text.close}
				</button>
				{/* Horizontal comparison stays keyboard scrollable on narrow displays. */}
				<section className="inventory-comparison-table" tabIndex={0} aria-label={text.compareTitle}>
					<table>
						<thead>
							<tr>
								<th scope="col">{text.compare}</th>
								{selected.map((v) => (
									<th key={v.vehicleKey} scope="col">
										{v.make} {v.model} {v.trim}
										<br />
										<small>{v.stockNumber ?? v.dealerName}</small>
										{!currentKeys.has(v.vehicleKey) && <p>{text.outside}</p>}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{text.rows.map((label, index) => (
								<tr key={label}>
									<th scope="row">{label}</th>
									{selected.map((v) => {
										const condition = v.productState
											? intl.formatMessage({
													id: `inventory.condition.${v.productState.toUpperCase()}`,
													defaultMessage: v.productState,
												})
											: undefined;
										const fuel = v.fuelType
											? intl.formatMessage({
													id: `inventory.enum.fuelType.${v.fuelType}`,
													defaultMessage: v.fuelType,
												})
											: undefined;
										const values = [
											v.priceLabel,
											v.modelYear,
											v.trim,
											condition,
											v.mileageLabel,
											v.transmission,
											fuel,
											v.dealerName,
										];
										return <td key={v.vehicleKey}>{values[index] ?? text.missing}</td>;
									})}
								</tr>
							))}
						</tbody>
					</table>
				</section>
				{chatError && (
					<p role="alert" className="text-sm text-danger">
						{chatError}
					</p>
				)}
				{onAsk && (
					<button type="button" onClick={onAsk}>
						{text.askCompare}
					</button>
				)}
			</dialog>
		</section>
	);
}
