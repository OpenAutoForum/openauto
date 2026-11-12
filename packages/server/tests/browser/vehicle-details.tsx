import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { VehicleDetailsView } from '../../widgets/inventory-app/components/details/VehicleDetailsView.js';
import { InventoryHighlightsNotice } from '../../widgets/inventory-app/components/inventory/InventoryBadges.js';
import { VehicleCard } from '../../widgets/inventory-app/components/inventory/VehicleCard.js';
import type { InventoryListingDetail } from '../../widgets/inventory-app/types/inventory.js';
import { IntlWrapper } from '../../widgets/shared/i18n/index.js';
import { MCPAppProvider } from '../../widgets/shared/index.js';
import { InventoryBrowserFixture } from './inventory-browser.js';
import { InventoryHostFixture } from './inventory-host.js';
import '../../widgets/shared/main.css';

// Deterministic demo images exercise intrinsic sizing without external photo services.
const images = [
	[1600, 900],
	[2400, 800],
	[600, 1200],
	[800, 800],
	[1920, 1080],
	[1600, 900],
].map(([width, height], index) => {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 800 450"><rect width="800" height="450" fill="#eee"/><rect x="200" y="125" width="400" height="200" rx="50" fill="hsl(${index * 60} 60% 45%)"/><text x="400" y="240" text-anchor="middle" font-size="40">Demo ${index + 1}</text></svg>`;
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
});
const params = new URLSearchParams(location.search);
const noImages = params.has('empty');
const detail: InventoryListingDetail = {
	vehicleKey: 'demo-vehicle',
	make: 'Demo',
	model: 'Vehicle',
	statusLabel: 'AVAILABLE',
	imageUrls: noImages ? [] : images,
	heroImageUrl: images[0],
	priceLines: [{ label: 'MSRP', amountLabel: '$45,000' }],
};
if (params.has('highlights')) {
	detail.presentation = {
		policyVersion: 'browser-v1',
		availabilityMode: 'EXCEPTIONS_ONLY',
		maxPrimaryHighlights: 1,
		maxSecondaryHighlights: 0,
	};
	detail.highlights = params.has('none')
		? []
		: [
				{
					code: params.has('long') ? 'CLIENT:FEATURED' : 'GOOD_DEAL',
					label: params.has('long')
						? 'A featured vehicle with a longer approved label for responsive display testing'
						: 'Good Deal',
					labelLocale: 'en-US',
					category: 'COMMERCIAL',
					source: { kind: 'DEMO', sourceId: 'browser-fixture' },
				},
			];
	detail.statusLabel = params.has('transit') ? 'IN_TRANSIT' : 'AVAILABLE';
	detail.previousPriceLabel = '$71,000.00';
}
function DetailJourneyFixture() {
	const [mode, setMode] = useState<'details' | 'contact' | 'contact-success' | 'results'>('details');
	const [submittedZip, setSubmittedZip] = useState('');
	if (mode === 'results')
		return (
			<main>
				<h1>Fixture inventory results</h1>
				<button type="button" onClick={() => setMode('details')}>
					Reopen vehicle
				</button>
			</main>
		);
	return (
		<>
			<VehicleDetailsView
				vehicles={[]}
				selectedVehicleKey={detail.vehicleKey}
				totalCount={1}
				fallbackBrand="Demo"
				detailState={{
					vehicleKey: detail.vehicleKey,
					detail,
					loading: false,
					error: null,
				}}
				selectedVehicleSummary={null}
				mode={mode}
				onBackToResults={() => setMode('results')}
				onBackToVehicle={() => setMode('details')}
				onSelectVehicle={() => {}}
				onLoadDetail={() => {}}
				onContactDealer={() => setMode('contact')}
				onContactSubmit={(values) => {
					setSubmittedZip(values.zipCode);
					setMode('contact-success');
				}}
				onOpenExternal={() => {}}
			/>
			<output hidden data-testid="submitted-zip">
				{submittedZip}
			</output>
		</>
	);
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing fixture root');
createRoot(root).render(
	<MCPAppProvider name="vehicle-details-browser-test">
		<IntlWrapper>
			{params.has('comparison-host') ? (
				<InventoryHostFixture />
			) : params.has('inventory') ? (
				<InventoryBrowserFixture />
			) : params.has('cards') ? (
				<div className="min-w-0 p-4">
					<InventoryHighlightsNotice />
					{[false, true].map((sidebarLayout) => (
						<div key={String(sidebarLayout)} data-testid={sidebarLayout ? 'sidebar' : 'grid'} className="mb-4 min-w-0">
							<VehicleCard
								vehicle={{
									...detail,
									priceLabel: '$45,000',
									imageUrl: noImages ? undefined : images[0],
								}}
								fallbackBrand="Demo"
								loading={false}
								selected={false}
								onView={() => {}}
								sidebarLayout={sidebarLayout}
							/>
						</div>
					))}{' '}
				</div>
			) : (
				<DetailJourneyFixture />
			)}
		</IntlWrapper>
	</MCPAppProvider>,
);
