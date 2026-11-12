import '../../inventory.css';
import { ArrowUpRight, Gauge, MapPin } from 'lucide-react';
import { useIntl } from 'react-intl';
import { Button } from '../../../shared/components/ui/Button.js';
import { cn } from '../../../shared/utils/cn.js';
import { PLACEHOLDER_IMAGE } from '../../assets/placeholders.js';
import type { InventoryVehicleSummary } from '../../types/inventory.js';
import { browserCopy } from '../../utils/browser-copy.js';
import { joinNonEmpty } from '../../utils/helpers.js';
import { InventoryBadges } from './InventoryBadges.js';

export function VehicleCard({
	vehicle,
	fallbackBrand,
	loading,
	selected,
	sidebarLayout = false,
	layout = 'gallery',
	onView,
	compared = false,
	comparisonDisabled = false,
	onCompare,
	onAsk,
}: {
	vehicle: InventoryVehicleSummary;
	fallbackBrand: string;
	loading: boolean;
	selected: boolean;
	sidebarLayout?: boolean;
	layout?: 'gallery' | 'list';
	onView: () => void;
	compared?: boolean;
	comparisonDisabled?: boolean;
	onCompare?: () => void;
	onAsk?: () => void;
}) {
	const intl = useIntl();
	const text = browserCopy(intl.locale);
	const title = joinNonEmpty(
		[vehicle.modelYear != null ? String(vehicle.modelYear) : undefined, vehicle.make ?? fallbackBrand, vehicle.model],
		' ',
	);
	// Distance belongs to the dealer, not the vehicle: the message template owns
	// the preposition so each locale resolves its own phrasing, and the pin icon
	// marks the line as a location before it is read.
	const dealerLine = vehicle.dealerName
		? intl.formatMessage(
				{
					id: vehicle.distanceLabel ? 'inventory.dealerLine' : 'inventory.dealerLine.noDistance',
					defaultMessage: vehicle.distanceLabel ? '{dealer} · {distance} away' : '{dealer}',
				},
				{ dealer: vehicle.dealerName, distance: vehicle.distanceLabel },
			)
		: undefined;
	const mileageLabel =
		vehicle.mileageLabel ??
		intl.formatMessage(
			vehicle.productState === 'New'
				? { id: 'inventory.card.newVehicle', defaultMessage: 'New' }
				: {
						id: 'inventory.card.mileageUnavailable',
						defaultMessage: 'Mileage unavailable',
					},
		);
	const mileageAria = vehicle.mileageLabel
		? intl.formatMessage(
				{
					id: 'inventory.card.mileageAria',
					defaultMessage: '{value} on the odometer',
				},
				{ value: vehicle.mileageLabel },
			)
		: mileageLabel;
	const resolvedTitle = title ?? fallbackBrand;
	const sidebarTitle = joinNonEmpty([resolvedTitle, vehicle.trim], ' ') ?? resolvedTitle;

	const handleClick = () => {
		if (!loading) onView();
	};

	const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
		if (loading) return;
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			onView();
		}
	};

	const viewAriaLabel = intl.formatMessage(
		{
			id: 'inventory.card.viewAria',
			defaultMessage: 'View {title}',
		},
		{
			title: joinNonEmpty([resolvedTitle, vehicle.trim, vehicle.dealerName, vehicle.vehicleKey], ' · '),
		},
	);
	const buttonLabel = loading
		? intl.formatMessage({
				id: 'inventory.card.loading',
				defaultMessage: 'Loading...',
			})
		: intl.formatMessage({
				id: 'inventory.card.view',
				defaultMessage: 'View',
			});
	const pricePrefixMessageId = vehicle.priceIsMsrp ? 'inventory.price.msrpPrefix' : 'inventory.price.usedPrefix';
	const pricePrefix = intl.formatMessage({
		id: pricePrefixMessageId,
		defaultMessage: vehicle.priceIsMsrp ? 'MSRP' : 'Price',
	});

	// ── Sidebar layout: compact horizontal row ──────────────────────────
	if (sidebarLayout) {
		return (
			<article className="h-full">
				<button
					type="button"
					tabIndex={loading ? -1 : 0}
					onClick={handleClick}
					onKeyDown={handleKeyDown}
					aria-disabled={loading}
					aria-expanded={selected}
					aria-label={viewAriaLabel}
					className={cn(
						loading ? 'cursor-default' : 'cursor-pointer',
						'flex w-full items-start gap-3.5 rounded-3xl px-3.5 py-3.5 text-left transition-colors',
						selected ? 'bg-surface-secondary' : 'bg-surface hover:bg-surface-secondary',
					)}
				>
					<div className="flex h-17.5 w-17.5 shrink-0 items-center justify-center rounded-[18px] border border-default bg-surface-secondary p-1.5">
						<img
							src={vehicle.imageUrl ?? PLACEHOLDER_IMAGE}
							alt={resolvedTitle}
							className="max-h-9.5 w-full object-contain"
							loading="lazy"
							onError={(e) => {
								e.currentTarget.src = PLACEHOLDER_IMAGE;
							}}
						/>
					</div>

					<div className="min-w-0 flex-1 pt-px">
						<h2 className="truncate text-[18px] font-medium leading-6 text-primary">{sidebarTitle}</h2>
						<div className="mt-1 flex flex-wrap items-center gap-2 text-[14px] leading-5 text-primary">
							{vehicle.priceLabel ? <span className="truncate">{vehicle.priceLabel}</span> : null}
							{vehicle.previousPriceLabel && <del className="text-xs text-secondary">{vehicle.previousPriceLabel}</del>}
							<InventoryBadges vehicle={vehicle} statusVariant="inline" />
						</div>
						<p className="mt-1 flex items-center gap-1 text-[14px] leading-5 text-secondary">
							<Gauge aria-hidden className="h-3.5 w-3.5 shrink-0" />
							<span aria-hidden className="truncate">
								{mileageLabel}
							</span>
							<span className="sr-only">{mileageAria}</span>
						</p>
						{dealerLine ? (
							<p className="mt-1 flex items-center gap-1 text-[14px] leading-5 text-secondary">
								<MapPin aria-hidden className="h-3.5 w-3.5 shrink-0" />
								<span className="truncate">{dealerLine}</span>
							</p>
						) : null}
					</div>
				</button>
			</article>
		);
	}

	const formatPrice = (value: number) =>
		intl.formatNumber(value, {
			style: 'currency',
			currency: vehicle.currencyCode ?? 'USD',
			maximumFractionDigits: 0,
		});
	const price = vehicle.numericPrice != null ? formatPrice(vehicle.numericPrice) : vehicle.priceLabel;
	const previous =
		vehicle.previousPriceLabel && vehicle.previousNumericPrice != null
			? formatPrice(vehicle.previousNumericPrice)
			: vehicle.previousPriceLabel;
	const identity = joinNonEmpty([vehicle.make ?? fallbackBrand, vehicle.model], ' ') ?? fallbackBrand;
	const condition = vehicle.productState
		? intl.formatMessage({
				id: `inventory.condition.${vehicle.productState.toUpperCase()}`,
				defaultMessage: vehicle.productState,
			})
		: undefined;
	return (
		<article
			className={cn('inventory-vehicle', layout === 'list' && 'inventory-vehicle-list', selected && 'is-selected')}
			aria-label={resolvedTitle}
		>
			<div className="inventory-photo">
				<img
					src={vehicle.imageUrl ?? PLACEHOLDER_IMAGE}
					alt={resolvedTitle}
					loading="lazy"
					onError={(event) => {
						if (event.currentTarget.src !== PLACEHOLDER_IMAGE) event.currentTarget.src = PLACEHOLDER_IMAGE;
					}}
				/>
				<div className="inventory-photo-badges">
					<InventoryBadges vehicle={vehicle} />
				</div>
			</div>
			<div className="inventory-vehicle-copy">
				<div className="inventory-vehicle-heading">
					<p className="inventory-year">{joinNonEmpty([vehicle.modelYear?.toString(), condition], ' · ')}</p>
					<h2>{identity}</h2>
					{vehicle.trim && <p className="inventory-trim">{vehicle.trim}</p>}
				</div>
				{(vehicle.productState !== 'New' || vehicle.mileageLabel) && (
					<p className="inventory-mileage">
						<Gauge aria-hidden size={16} />
						<span aria-hidden>{mileageLabel}</span>
						<span className="sr-only">{mileageAria}</span>
					</p>
				)}
				<div className="inventory-price">
					{price && <strong>{price}</strong>}
					{previous && <del>{previous}</del>}
				</div>
				{price && vehicle.priceIsMsrp && <p className="inventory-price-caption">{pricePrefix}</p>}
				{dealerLine && (
					<p className="inventory-dealer">
						<MapPin aria-hidden size={16} />
						<span>{dealerLine}</span>
					</p>
				)}
				<div className="inventory-view">
					<Button
						type="button"
						onClick={handleClick}
						disabled={loading}
						size="2xl"
						data-vehicle-key={vehicle.vehicleKey}
						pill={false}
						aria-label={viewAriaLabel}
					>
						{buttonLabel}
						<ArrowUpRight aria-hidden size={16} />
					</Button>
				</div>
				{onCompare && (
					<label className="inventory-compare-select">
						<input
							type="checkbox"
							checked={compared}
							disabled={comparisonDisabled && !compared}
							onChange={onCompare}
							aria-label={`${text.select}: ${sidebarTitle} · ${vehicle.dealerName ?? ''} · ${vehicle.vehicleKey}`}
						/>
						{text.compare}
					</label>
				)}
				{onAsk && (
					<button type="button" className="inventory-chat-action" onClick={onAsk}>
						{text.ask}
					</button>
				)}
			</div>
		</article>
	);
}
