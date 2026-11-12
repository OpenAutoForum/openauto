import { PackNotice } from '../../../shared/components/WidgetShell.js';
/**
 * VehicleDetailsView — self-contained detail view
 *
 * Takes over the entire viewport when a vehicle is selected.
 * Owns its own height/scroll management — no inherited styles from search view.
 *
 * Composer visibility in fullscreen is a host-side behavior tied to main chat
 * scroll position — confirmed not fixable from widget code (tested with bare div).
 */

import { useEffect, useRef } from 'react';
import { useIntl } from 'react-intl';
import { useMCPApp } from '../../../shared/hooks/use-mcp-app.js';
import { useMediaQuery } from '../../../shared/hooks/use-media-query.js';
import type { DetailState } from '../../hooks/useDetailController.js';
import type { InventoryListingDetail, InventoryVehicleSummary } from '../../types/inventory.js';
import { formatLabelFromIdentifier } from '../../utils/formatters.js';
import { ContactDealerFlow } from '../contact/ContactDealerFlow.js';
import type { ContactDealerFormValues } from '../contact/ContactDealerForm.js';
import { contactCopy } from '../contact/contact-copy.js';
import { InventoryBadges, InventoryHighlightsNotice } from '../inventory/InventoryBadges.js';
import { InventorySnapshotNotice } from '../inventory/InventorySnapshotNotice.js';
import { VehicleCard } from '../inventory/VehicleCard.js';
import { ImageCarousel } from './ImageCarousel.js';

type DetailRouteMode = 'details' | 'contact' | 'contact-success';

interface VehicleDetailsViewProps {
	vehicles: InventoryVehicleSummary[];
	selectedVehicleKey: string;
	totalCount: number;
	fallbackBrand: string;
	marketLocale?: string;
	detailState: DetailState;
	selectedVehicleSummary: InventoryVehicleSummary | null;
	mode: DetailRouteMode;
	onBackToResults?: () => void;
	onBackToVehicle?: () => void;
	onSelectVehicle: (vehicleKey: string) => void;
	onLoadDetail: (vehicleKey: string) => void;
	onContactDealer: () => void;
	onContactSubmit: (values: ContactDealerFormValues) => void | Promise<void>;
	onOpenExternal: (url: string) => void;
}

export function VehicleDetailsView({
	vehicles,
	selectedVehicleKey,
	totalCount,
	fallbackBrand,
	marketLocale,
	detailState,
	selectedVehicleSummary,
	mode,
	onBackToResults,
	onBackToVehicle,
	onSelectVehicle,
	onLoadDetail,
	onContactDealer,
	onContactSubmit,
	onOpenExternal,
}: VehicleDetailsViewProps) {
	const intl = useIntl();
	const copy = contactCopy(intl.locale);
	const { app, hostContext } = useMCPApp();
	const loadDetailRef = useRef(onLoadDetail);
	const backRef = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		if (mode === 'details') backRef.current?.focus({ preventScroll: true });
	}, [mode]);
	const isDesktop = useMediaQuery('(min-width: 1024px)');
	const safeAreaBottom = getSafeAreaInset(hostContext, 'bottom');
	const safeAreaTop = getSafeAreaInset(hostContext, 'top');
	const selectedDetail = detailState.detail?.vehicleKey === selectedVehicleKey ? detailState.detail : null;
	const selectedError = detailState.vehicleKey === selectedVehicleKey ? detailState.error : null;
	const showLoading = detailState.loading || (!selectedDetail && !selectedError);

	// Request fullscreen on mount
	useEffect(() => {
		if (app) {
			void app
				.requestDisplayMode({ mode: 'fullscreen' })
				.catch((err) => console.warn('[details] fullscreen rejected', err));
		}
	}, [app]);

	// Keep the latest loader without retriggering the selected-key effect.
	useEffect(() => {
		loadDetailRef.current = onLoadDetail;
	}, [onLoadDetail]);

	// Load detail when vehicle key changes
	useEffect(() => {
		loadDetailRef.current(selectedVehicleKey);
	}, [selectedVehicleKey]);

	const showContactFlow = mode === 'contact' || mode === 'contact-success';
	const showSidebar = isDesktop && mode !== 'contact';

	return (
		<div
			className="flex overflow-hidden bg-surface text-primary"
			style={{
				height: '100vh',
				maxHeight: '100vh',
				// Use the largest inset, not their sum: host and browser may describe the same obstruction.
				paddingTop: !isDesktop
					? `max(var(--safe-area-top, 0px), env(safe-area-inset-top, 0px), ${safeAreaTop}px)`
					: undefined,
			}}
		>
			{/* Desktop sidebar */}
			{showSidebar && (
				<div className="h-full w-88.5 min-w-88.5 max-w-88.5 overflow-y-auto border-r border-subtle bg-surface">
					<div className="px-3 pt-7 pb-6">
						<header className="pl-17.25 pb-4.5">
							<h1 className="text-base font-medium leading-6 text-primary">
								{totalCount} {copy.found}
								<span className="block text-sm text-secondary">
									{vehicles.length} {copy.loaded}
								</span>
							</h1>
						</header>
						<div className="flex flex-col gap-3.5">
							{vehicles.map((vehicle) => (
								<VehicleCard
									key={vehicle.vehicleKey}
									vehicle={vehicle}
									fallbackBrand={fallbackBrand}
									loading={false}
									selected={vehicle.vehicleKey === selectedVehicleKey}
									sidebarLayout
									onView={() => onSelectVehicle(vehicle.vehicleKey)}
								/>
							))}
						</div>
					</div>
				</div>
			)}

			{/* Detail content area */}
			<div
				className={`flex min-h-0 min-w-0 flex-1 flex-col ${mode === 'details' ? 'overflow-y-auto' : 'overflow-hidden'}`}
			>
				{!showContactFlow && onBackToResults && (
					<button
						type="button"
						ref={backRef}
						onClick={onBackToResults}
						className="m-3 min-h-11 shrink-0 self-start rounded-md px-3 text-sm underline focus-visible:outline-2"
					>
						{copy.backResults}
					</button>
				)}
				{showContactFlow && (
					<ContactDealerFlow
						marketLocale={marketLocale}
						selectedVehicle={selectedDetail}
						selectedVehicleSummary={selectedVehicleSummary}
						fallbackBrand={fallbackBrand}
						isDesktop={isDesktop}
						mode={mode === 'contact' ? 'form' : 'success'}
						onSubmit={onContactSubmit}
						onBack={mode === 'contact' ? onBackToVehicle : onBackToResults}
						safeAreaBottom={safeAreaBottom}
					/>
				)}

				{!showContactFlow && (
					<>
						{showLoading && (
							<div className="flex h-full items-center justify-center">
								<p className="text-sm text-secondary">
									{intl.formatMessage({
										id: 'inventory.detail.loading',
										defaultMessage: 'Loading details...',
									})}
								</p>
							</div>
						)}

						{selectedError && !showLoading && (
							<div className="flex h-full items-center justify-center">
								<p className="text-sm text-danger">{selectedError}</p>
							</div>
						)}

						{selectedDetail && !showLoading && (
							<DetailContent
								detail={selectedDetail}
								fallbackBrand={fallbackBrand}
								isDesktop={isDesktop}
								onContactDealer={onContactDealer}
								onOpenExternal={onOpenExternal}
							/>
						)}
					</>
				)}
			</div>
		</div>
	);
}

function getSafeAreaInset(hostContext: unknown, edge: 'top' | 'bottom') {
	const context = hostContext as
		| {
				safeAreaInsets?: { top?: number; bottom?: number };
				safeArea?: { top?: number; bottom?: number };
		  }
		| undefined;
	const value =
		context?.safeAreaInsets?.[edge] ??
		context?.safeArea?.[edge] ??
		window.openai?.safeArea?.insets?.[edge] ??
		window.openai?.safeArea?.[edge];

	return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}

/* ─── Detail content sections ──────────────────────────────────────── */

function DetailContent({
	detail,
	fallbackBrand,
	isDesktop,
	onContactDealer,
	onOpenExternal,
}: {
	detail: InventoryListingDetail;
	fallbackBrand: string;
	isDesktop: boolean;
	onContactDealer: () => void;
	onOpenExternal: (url: string) => void;
}) {
	const intl = useIntl();
	const copy = contactCopy(intl.locale);
	const title = [detail.modelYear, detail.make ?? fallbackBrand, detail.model, detail.trim].filter(Boolean).join(' ');

	const transmission = detail.transmission
		? ({ AUTOMATIC: copy.automatic, MANUAL: copy.manual }[detail.transmission.toUpperCase()] ?? detail.transmission)
		: undefined;
	const driveTrain = detail.driveTrain
		? ({ FWD: copy.fwd, RWD: copy.rwd, AWD: copy.awd }[detail.driveTrain.toUpperCase()] ?? detail.driveTrain)
		: undefined;
	// Build the same summary from structured fields so known technical values
	// are localized in both the header and specifications. Keep provider prose.
	const subtitle = [detail.engine, driveTrain, transmission].filter(Boolean).join(' • ') || detail.subtitle;

	const finalPriceLabel =
		detail.priceLines.find((line) => line.emphasis)?.amountLabel ?? detail.priceLines[0]?.amountLabel;
	const externalListingUrl = detail.listingUrl ?? detail.dealerUrl;

	const titleContent = (
		<div className="min-w-0">
			{detail.isInventorySnapshot && <InventorySnapshotNotice />}
			{detail.highlights?.some((highlight) => highlight.source.kind === 'DEMO') && <InventoryHighlightsNotice />}
			{detail.dealerName && <p className="text-sm leading-5 text-secondary">{detail.dealerName}</p>}
			<h2 className="mt-1 text-[22px] font-semibold leading-7 text-primary">{title}</h2>
			{detail.mileageLabel && <p className="mt-1 text-sm text-secondary">{detail.mileageLabel}</p>}
			{subtitle && <p className="mt-0.5 text-sm leading-5 text-secondary">{subtitle}</p>}
			<div className="mt-2 flex items-center gap-2">
				<InventoryBadges vehicle={detail} statusVariant="inline" />
			</div>
			{finalPriceLabel && (
				<p className="mt-2 text-xl font-semibold text-primary">
					{finalPriceLabel}
					{detail.previousPriceLabel && (
						<del className="ml-2 text-sm font-normal text-secondary">{detail.previousPriceLabel}</del>
					)}
				</p>
			)}
		</div>
	);

	const ctaContent = (
		<div className={isDesktop ? 'flex min-w-0 flex-col gap-2.5' : 'mt-4 flex flex-col gap-2.5'}>
			<button
				type="button"
				onClick={onContactDealer}
				className="btn-primary-solid flex min-h-11 w-full items-center justify-center rounded-full px-6 text-sm font-medium transition-colors"
			>
				{copy.contact}
			</button>
			{externalListingUrl && (
				<button
					type="button"
					onClick={() => onOpenExternal(externalListingUrl)}
					className="btn-secondary-outline flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full px-6 text-sm font-medium transition-colors"
				>
					{intl.formatMessage({
						id: detail.listingUrl ? 'inventory.detail.viewVehicleListing' : 'inventory.detail.viewListing',
						defaultMessage: detail.listingUrl ? 'View vehicle listing' : 'View dealer listing',
					})}
					<ExternalLinkIcon />
				</button>
			)}
		</div>
	);
	const desktopInsetClass = 'ml-6';
	const desktopSectionClass = `${desktopInsetClass} w-[min(482px,calc(100%-48px))]`;

	return (
		<div className={isDesktop ? 'pt-9 pb-20' : 'pb-20'}>
			<PackNotice />

			{/* Title block + CTAs */}
			<div
				className={
					isDesktop ? 'mt-6 grid grid-cols-[minmax(0,1fr)_minmax(160px,220px)] items-start gap-6 px-6' : 'mt-5 px-3.5'
				}
			>
				{titleContent}
				{ctaContent}
			</div>
			<div className="mt-5">
				{/* Image carousel */}
				<div className={isDesktop ? 'px-6' : ''}>
					<ImageCarousel key={detail.vehicleKey} images={detail.imageUrls} alt={title} isDesktop={isDesktop} />
				</div>
			</div>

			{/* Price Breakdown */}
			{detail.priceLines.length > 0 && (
				<section className={isDesktop ? `mt-14 ${desktopSectionClass}` : 'mt-7 px-3.5'}>
					<h3 className="text-lg font-semibold leading-6 text-primary">
						{intl.formatMessage({
							id: 'inventory.detail.priceSectionTitle',
							defaultMessage: 'Price Breakdown',
						})}
					</h3>
					<div className="mt-4 space-y-3">
						{detail.priceLines.map((line) => (
							<div
								key={line.label}
								className={`flex items-center justify-between ${line.emphasis ? 'border-t border-subtle pt-3 font-semibold' : ''}`}
							>
								<span className={`text-sm ${line.emphasis ? 'text-primary' : 'text-secondary'}`}>
									{getLocalizedPriceLineLabel(line.label, intl)}
								</span>
								<span className="text-sm text-primary">{line.amountLabel}</span>
							</div>
						))}
					</div>
				</section>
			)}

			{/* Vehicle Details */}
			<section className={isDesktop ? `mt-14 ${desktopSectionClass}` : 'mt-7 px-3.5'}>
				<h3 className="text-lg font-semibold leading-6 text-primary">
					{intl.formatMessage({
						id: 'inventory.detail.vehicleSectionTitle',
						defaultMessage: 'Vehicle Details',
					})}
				</h3>
				<div className="mt-4 grid grid-cols-2 gap-x-7 gap-y-4">
					<SpecField
						label={intl.formatMessage({
							id: 'inventory.detail.spec.mileage',
							defaultMessage: 'Mileage',
						})}
						value={detail.mileageLabel}
					/>
					<SpecField
						label={intl.formatMessage({
							id: 'inventory.detail.spec.exteriorColor',
							defaultMessage: 'Exterior color',
						})}
						value={detail.exteriorColor}
						colorDot={detail.exteriorColor}
					/>
					<SpecField
						label={intl.formatMessage({
							id: 'inventory.detail.spec.interiorColor',
							defaultMessage: 'Interior color',
						})}
						value={detail.interiorColor}
						colorDot={detail.interiorColor}
					/>
					<SpecField
						label={intl.formatMessage({
							id: 'inventory.detail.spec.fuelType',
							defaultMessage: 'Fuel type',
						})}
						value={formatFuelTypeValue(detail.fuelType, intl)}
					/>
					<SpecField
						label={intl.formatMessage({
							id: 'inventory.detail.spec.transmission',
							defaultMessage: 'Gear type',
						})}
						value={transmission}
					/>
					<SpecField
						label={intl.formatMessage({
							id: 'inventory.detail.spec.driveTrain',
							defaultMessage: 'Drive train',
						})}
						value={driveTrain}
					/>
				</div>
			</section>
			{(detail.vin || detail.stockNumber) && (
				<details className={isDesktop ? `mt-8 ${desktopSectionClass}` : 'mt-7 px-3.5'}>
					<summary className="min-h-11 cursor-pointer text-sm font-medium">{copy.identifiers}</summary>
					<div className="grid grid-cols-2 gap-4">
						{' '}
						<SpecField
							label={intl.formatMessage({
								id: 'inventory.detail.spec.vin',
								defaultMessage: 'VIN',
							})}
							value={detail.vin}
						/>
						<SpecField
							label={intl.formatMessage({
								id: 'inventory.detail.spec.stockNumber',
								defaultMessage: 'Stock #',
							})}
							value={detail.stockNumber}
						/>
					</div>
				</details>
			)}

			{/* Dealer Details */}
			{(detail.dealerName || detail.dealerAddress || detail.dealerPhone) && (
				<section className={isDesktop ? `mt-14 ${desktopSectionClass}` : 'mt-7 px-3.5'}>
					<h3 className="text-lg font-semibold leading-6 text-primary">
						{intl.formatMessage({
							id: 'inventory.detail.dealerSectionTitle',
							defaultMessage: 'Dealer Details',
						})}
					</h3>
					<div className="mt-4 space-y-3">
						{detail.dealerName && <p className="text-sm font-medium text-primary">{detail.dealerName}</p>}
						{detail.dealerAddress && (
							<div className="flex items-start gap-2">
								<LocationIcon />
								<p className="text-sm leading-5 text-primary">{detail.dealerAddress}</p>
							</div>
						)}
						{detail.dealerPhone && (
							<div className="flex items-center gap-2">
								<PhoneIcon />
								<p className="text-sm leading-5 text-primary">{detail.dealerPhone}</p>
							</div>
						)}
					</div>
				</section>
			)}
		</div>
	);
}

/* ─── Spec field ───────────────────────────────────────────────────── */

const COLOR_MAP: Record<string, string> = {
	black: '#000000',
	white: '#FFFFFF',
	gray: '#808080',
	grey: '#808080',
	silver: '#C0C0C0',
	red: '#CC0000',
	blue: '#0066CC',
	green: '#228B22',
	brown: '#8B4513',
	beige: '#F5F5DC',
};

function SpecField({ label, value, colorDot }: { label: string; value?: string; colorDot?: string }) {
	if (!value) return null;

	const dotColor = colorDot ? (COLOR_MAP[colorDot.toLowerCase()] ?? '#808080') : undefined;

	return (
		<div>
			<p className="text-xs leading-4 text-secondary">{label}</p>
			<div className="mt-1 flex items-center gap-1.5">
				{dotColor && (
					<span
						className="inline-block h-3 w-3 rounded-full border border-default"
						style={{ backgroundColor: dotColor }}
					/>
				)}
				<p className="min-w-0 break-words text-sm leading-5 text-primary">{value}</p>
			</div>
		</div>
	);
}

function formatFuelTypeValue(fuelType: string | undefined, intl: ReturnType<typeof useIntl>): string | undefined {
	if (!fuelType) return undefined;

	return intl.formatMessage({
		id: `inventory.enum.fuelType.${fuelType}`,
		defaultMessage: formatLabelFromIdentifier(fuelType) ?? fuelType,
	});
}

function getLocalizedPriceLineLabel(label: string, intl: ReturnType<typeof useIntl>): string {
	const normalized = label.trim().toLowerCase();
	let messageId: string | undefined;
	if (normalized.includes('msrp')) {
		messageId = 'inventory.price.msrpPrefix';
	} else if (normalized.includes('retail')) {
		messageId = 'inventory.price.usedPrefix';
	} else if (normalized.includes('final')) {
		messageId = 'inventory.price.finalPrefix';
	} else if (normalized.includes('sale')) {
		messageId = 'inventory.price.salePrefix';
	} else if (normalized.includes('list')) {
		messageId = 'inventory.price.listPrefix';
	} else if (normalized.includes('internet')) {
		messageId = 'inventory.price.internetPrefix';
	}

	if (!messageId) return label;

	return intl.formatMessage({
		id: messageId,
		defaultMessage: label,
	});
}

/* ─── Icons ────────────────────────────────────────────────────────── */

function LocationIcon() {
	return (
		<svg
			width="16"
			height="16"
			viewBox="0 0 16 16"
			fill="none"
			className="mt-0.5 shrink-0 text-secondary"
			aria-hidden="true"
		>
			<path
				d="M8 1.5C5.51 1.5 3.5 3.51 3.5 6C3.5 9.25 8 14.5 8 14.5S12.5 9.25 12.5 6C12.5 3.51 10.49 1.5 8 1.5ZM8 7.75C7.04 7.75 6.25 6.96 6.25 6C6.25 5.04 7.04 4.25 8 4.25C8.96 4.25 9.75 5.04 9.75 6C9.75 6.96 8.96 7.75 8 7.75Z"
				fill="currentColor"
			/>
		</svg>
	);
}

function PhoneIcon() {
	return (
		<svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0 text-secondary" aria-hidden="true">
			<path
				d="M4.27 6.99C5.27 8.93 6.89 10.55 8.83 11.55L10.33 10.05C10.52 9.86 10.8 9.8 11.04 9.89C11.82 10.15 12.66 10.29 13.5 10.29C13.91 10.29 14.25 10.63 14.25 11.04V13.5C14.25 13.91 13.91 14.25 13.5 14.25C7.15 14.25 2 9.1 2 2.75C2 2.34 2.34 2 2.75 2H5.21C5.62 2 5.96 2.34 5.96 2.75C5.96 3.6 6.1 4.43 6.36 5.21C6.44 5.45 6.39 5.72 6.19 5.92L4.27 6.99Z"
				fill="currentColor"
			/>
		</svg>
	);
}

function ExternalLinkIcon() {
	return (
		<svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="shrink-0" aria-hidden="true">
			<path
				d="M11 7.66667V11.6667C11 12.0203 10.8595 12.3594 10.6095 12.6095C10.3594 12.8595 10.0203 13 9.66667 13H2.33333C1.97971 13 1.64057 12.8595 1.39052 12.6095C1.14048 12.3594 1 12.0203 1 11.6667V4.33333C1 3.97971 1.14048 3.64057 1.39052 3.39052C1.64057 3.14048 1.97971 3 2.33333 3H6.33333M9 1H13M13 1V5M13 1L5.66667 8.33333"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}
