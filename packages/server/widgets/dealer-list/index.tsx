import '../shared/main.css';

import type { Dealer, SearchDealersResponse } from '@openautoforum/standards/dealer';
import { Globe, MapPin, Phone } from 'lucide-react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FormattedMessage, useIntl } from 'react-intl';
import { Badge } from '../shared/components/ui/Badge.js';
import { Button } from '../shared/components/ui/Button.js';
import { TextLink } from '../shared/components/ui/TextLink.js';
import { IntlWrapper } from '../shared/i18n/index.js';
import {
	MCPAppProvider,
	useMCPAppContext,
	useToolOutput,
	WidgetEmptyState,
	WidgetLoadingState,
	WidgetShell,
} from '../shared/index.js';
import { formatDistance, getSchedulerFormatterOptions, metricUnit, metricValue } from '../shared/utils/index.js';

// ── Utilities ──────────────────────────────────────────────────────────

function getDistanceBadgeColor(miles: number | undefined): 'success' | 'info' | 'secondary' {
	if (miles === undefined) return 'secondary';
	if (miles < 5) return 'success';
	if (miles < 15) return 'info';
	return 'secondary';
}

function formatAddress(dealer: Dealer): string {
	if (dealer.street && dealer.city && dealer.state) {
		const zip = dealer.zip ? ` ${dealer.zip}` : '';
		return `${dealer.street}, ${dealer.city}, ${dealer.state}${zip}`;
	}
	return dealer.address ?? dealer.addressTitle ?? '';
}

function getDomainFromUrl(url: string): string {
	try {
		return new URL(url).hostname;
	} catch {
		return url;
	}
}

// ── DealerCard ─────────────────────────────────────────────────────────

export function DealerCard({ dealer }: { dealer: Dealer }) {
	const intl = useIntl();
	const mcp = useMCPAppContext();
	const [actionError, setActionError] = useState(false);
	const address = formatAddress(dealer);
	const distanceValue = metricValue(dealer.distance);
	const distanceMi =
		distanceValue === undefined
			? undefined
			: metricUnit(dealer.distance, 'mi') === 'km'
				? distanceValue / 1.609344
				: distanceValue;
	const distanceLabel = formatDistance(dealer.distance, getSchedulerFormatterOptions(intl.locale));
	const aria = (id: string) => intl.formatMessage({ id }, { dealer: dealer.dealerName });

	const openLink = async (url: string) => {
		setActionError(false);
		try {
			mcp?.app ? await mcp.app.openLink({ url }) : window.open(url, '_blank', 'noopener');
		} catch {
			setActionError(true);
		}
	};
	const handleCall = () => openLink(`tel:${dealer.contactDetails}`);
	const handleDirections = () => {
		const mapsQuery = dealer.position
			? `${dealer.position.latitude},${dealer.position.longitude}`
			: encodeURIComponent(address);
		return openLink(`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`);
	};

	return (
		<div className="flex-shrink-0 w-72 text-left p-4 rounded-xl border border-subtle bg-surface flex flex-col">
			{/* Header: Name and distance badge */}
			<div className="flex items-start justify-between gap-2">
				<h3 className="heading-sm truncate flex-1">{dealer.dealerName}</h3>
				{distanceLabel && <Badge color={getDistanceBadgeColor(distanceMi)}>{distanceLabel}</Badge>}
			</div>

			{/* Address */}
			{address && (
				<p className="mt-1 text-sm text-secondary">
					{dealer.street && dealer.city && dealer.state ? (
						<>
							{dealer.street}
							<br />
							{dealer.city}, {dealer.state}
							{dealer.zip ? ` ${dealer.zip}` : ''}
						</>
					) : (
						address
					)}
				</p>
			)}

			{/* Contact info */}
			<div className="mt-3 flex flex-col gap-1 text-sm text-secondary">
				{dealer.contactDetails && (
					<div className="flex items-center gap-2">
						<Phone className="size-3.5 flex-shrink-0" />
						<TextLink
							href={`tel:${dealer.contactDetails}`}
							underline
							className="truncate"
							aria-label={aria('schedulerList.dealers.callAria')}
						>
							{dealer.contactDetails}
						</TextLink>
					</div>
				)}
				{dealer.website && (
					<div className="flex items-center gap-2">
						<Globe className="size-3.5 flex-shrink-0" />
						<TextLink
							href={dealer.website}
							underline
							className="truncate"
							aria-label={aria('schedulerList.dealers.websiteAria')}
						>
							{getDomainFromUrl(dealer.website)}
						</TextLink>
					</div>
				)}
			</div>

			{/* Action buttons */}
			<div className="mt-auto pt-3 flex gap-2">
				{dealer.contactDetails && (
					<Button
						size="sm"
						variant="soft"
						color="secondary"
						onClick={handleCall}
						className="flex-1"
						aria-label={aria('schedulerList.dealers.callAria')}
					>
						<Phone className="size-4" />
						<FormattedMessage id="dealerList.call" defaultMessage="Call" />
					</Button>
				)}
				<Button
					size="sm"
					variant="soft"
					color="secondary"
					onClick={handleDirections}
					className="flex-1"
					aria-label={aria('schedulerList.dealers.directionsAria')}
				>
					<MapPin className="size-4" />
					<FormattedMessage id="dealerList.directions" defaultMessage="Directions" />
				</Button>
			</div>
			{actionError && (
				<p role="alert" className="mt-2 text-sm text-secondary">
					{intl.formatMessage({ id: 'schedulerList.actionError' })}
				</p>
			)}
		</div>
	);
}

// ── DealerListWidgetContent ────────────────────────────────────────────

export function DealerListWidgetContent() {
	const mcp = useMCPAppContext();
	const output = useToolOutput<SearchDealersResponse>();
	const intl = useIntl();

	if (mcp?.error || mcp?.isCancelled || mcp?.toolResult?.isError || (output && 'error' in output)) {
		return (
			<div role="alert">
				<WidgetEmptyState
					title={intl.formatMessage({ id: 'schedulerList.errorTitle' })}
					description={intl.formatMessage({
						id: 'schedulerList.errorDescription',
					})}
				/>
			</div>
		);
	}
	if (!output) {
		return <WidgetLoadingState description={intl.formatMessage({ id: 'dealerList.loading' })} />;
	}

	const dealers = output.dealers ?? [];

	if (dealers.length === 0) {
		return (
			<WidgetEmptyState
				title={intl.formatMessage({
					id: 'dealerList.empty.title',
					defaultMessage: 'No dealers found',
				})}
				description={intl.formatMessage({
					id: 'dealerList.empty.description',
					defaultMessage: 'Try a different location or search term.',
				})}
			/>
		);
	}

	const count = output.count ?? dealers.length;

	return (
		<WidgetShell className="p-4">
			<div className="mb-4">
				<h2 className="heading-sm">
					{intl.formatMessage(
						{
							id: 'schedulerList.dealers.count',
						},
						{ count },
					)}
				</h2>
			</div>
			<div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-thin">
				{dealers.map((dealer) => (
					<DealerCard key={dealer.dealerId} dealer={dealer} />
				))}
			</div>
		</WidgetShell>
	);
}

// ── DealerListWidget ───────────────────────────────────────────────────

function DealerListWidget() {
	return (
		<MCPAppProvider name="dealer-list">
			<IntlWrapper>
				<DealerListWidgetContent />
			</IntlWrapper>
		</MCPAppProvider>
	);
}

// ── Mount ──────────────────────────────────────────────────────────────

const rootElement = typeof document === 'undefined' ? null : document.getElementById('root');
if (rootElement) {
	createRoot(rootElement).render(
		<StrictMode>
			<DealerListWidget />
		</StrictMode>,
	);
}
