import { useCallback, useState } from 'react';
import { createIntl, RawIntlProvider } from 'react-intl';
import { InventoryBrowser } from '../../widgets/inventory-app/components/inventory/InventoryBrowser.js';
import type {
	AvailableInventoryFilters,
	InventoryVehicleSummary,
	SearchInput,
	SearchOutput,
	SearchResult,
} from '../../widgets/inventory-app/types/inventory.js';
import { normalizeSearchPayload } from '../../widgets/inventory-app/utils/normalizeSearch.js';
import en from '../../widgets/shared/i18n/messages/en-US.js';
import pt from '../../widgets/shared/i18n/messages/pt-BR.js';

const image = (color: string) =>
	`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600" viewBox="0 0 1200 600"><rect width="1200" height="600" fill="#f6f7f8"/><path d="M180 370 L240 230 L430 180 L780 190 L960 310 L1020 370 L1020 450 L180 450Z" fill="${color}"/><circle cx="360" cy="440" r="65" fill="#222"/><circle cx="850" cy="440" r="65" fill="#222"/></svg>`)}`;
// `?regional` renders a single-make, Portuguese, BRL, kilometre catalog; the default is a multi-make US catalog.
const isRegional = new URLSearchParams(location.search).has('regional');
const currencyCode = isRegional ? 'BRL' : 'USD';
const regionalFixtures: SearchResult[] = Array.from({ length: 16 }, (_, index) => ({
	vehicleKey: `regional-${index}`,
	stockNumber: `REG-${index}`,
	modelYear: '2026',
	make: 'Example Motors',
	model: ['Kestrix', 'Lumora One'][index % 2],
	trim: 'Demo trim',
	productState: 'NEW',
	inventoryStatus: 'AVAILABLE',
	bodyStyle: index < 12 ? 'SUV' : 'SEDAN',
	primaryImageHref: image('#d5b728'),
	dealer: { dealerName: 'Concessionária de demonstração', distance: { value: 12, uom: 'KILOMETERS' } },
	price: { prices: [{ value: 70000 + index * 8000, currencyCode: 'BRL' }] },
}));
const fixtures: SearchResult[] = isRegional
	? regionalFixtures
	: Array.from({ length: 16 }, (_, index) => ({
			vehicleKey: `demo-${index}`,
			stockNumber: `DEMO-${index}`,
			modelYear: '2025',
			make: ['Example Motors', 'Northgate Motors', 'Sample Auto', 'Demo Wheels'][index % 4],
			model: ['Kestrix', 'Lumora One', 'Orion', 'Summit'][index % 4],
			trim: 'Demo trim',
			productState: index % 3 === 0 ? 'NEW' : 'USED',
			inventoryStatus: 'AVAILABLE',
			bodyStyle: index < 12 ? 'SUV' : 'SEDAN',
			odometer: { value: 35000 + index * 1000, uom: 'mi' },
			primaryImageHref: image(['#aab0b5', '#284b6b', '#aaa', '#685e50'][index % 4]),
			dealer: {
				dealerName: 'Fictional demo dealer',
				distance: { value: 125, uom: 'MILES' },
			},
			price: { prices: [{ value: 20000 + index * 1500, currencyCode: 'USD' }] },
			...(index % 2 === 0
				? {
						highlights: [
							{
								code: 'PRICE_DROP',
								label: 'Price Drop',
								labelLocale: 'en-US',
								category: 'COMMERCIAL',
								source: { kind: 'DEMO', sourceId: 'browser' },
								priceChange: {
									previousPrice: {
										value: 22000 + index * 1500,
										currencyCode: 'USD',
									},
									currentPrice: {
										value: 20000 + index * 1500,
										currencyCode: 'USD',
									},
								},
							},
						],
					}
				: {}),
		}));
function matches(vehicle: SearchResult, request: SearchInput, includeMakes = true) {
	return (
		(!includeMakes || !request.makes?.length || request.makes.includes(vehicle.make)) &&
		(!request.bodyStyles?.length || request.bodyStyles.includes(vehicle.bodyStyle ?? '')) &&
		(!request.productStates?.length || request.productStates.includes(vehicle.productState)) &&
		(request.maxPrice == null || (vehicle.price?.prices?.[0]?.value ?? 0) <= request.maxPrice)
	);
}
function payload(request: SearchInput): SearchOutput {
	const candidates = fixtures.filter((vehicle) => matches(vehicle, request, false));
	const makes = isRegional ? ['Example Motors'] : ['Sample Auto', 'Demo Wheels', 'Northgate Motors', 'Example Motors'];
	const filters: AvailableInventoryFilters = {
		scope: 'brand',
		makes,
		makeCounts: makes.map((make) => ({
			make,
			count: candidates.filter((vehicle) => vehicle.make === make).length,
		})),
		models: [],
		modelYears: [],
		trims: [],
		bodyStyles: ['SUV', 'SEDAN'],
		fuelTypes: [],
		driveTrains: [],
		transmissions: [],
		exteriorColors: [],
		interiorColors: [],
		productStates: ['NEW', 'USED'],
		inventoryStatuses: ['AVAILABLE'],
		priceRange: {
			min: isRegional ? 60000 : 20000,
			max: isRegional ? 250000 : 50000,
			currencyCode,
		},
	};
	const results = fixtures.filter((vehicle) => matches(vehicle, request));
	if (request.sortBy === 'PRICE_DESC') results.reverse();
	return {
		results,
		totalResults: results.length,
		availableFilters: filters,
		presentation: {
			policyVersion: 'browser',
			availabilityMode: 'EXCEPTIONS_ONLY',
			maxPrimaryHighlights: 1,
			maxSecondaryHighlights: 0,
		},
	};
}
export function InventoryBrowserFixture() {
	const [request, setRequest] = useState<SearchInput>(
		isRegional
			? { latitude: -23.5505, longitude: -46.6333, distanceUnit: 'KILOMETERS' }
			: {
					bodyStyles: ['SUV'],
					postalCode: '97701',
					maxDistance: 1500,
					minPrice: 10000,
					modelYears: ['2025'],
				},
	);
	const [loadedLimit, setLoadedLimit] = useState(6);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [generation, setGeneration] = useState(0);
	const [layout, setLayout] = useState<'gallery' | 'list'>('gallery');
	const [page, setPage] = useState(0);
	const [scroll, setScroll] = useState(0);
	const saveScroll = useCallback((left: number) => {
		setScroll(left);
	}, []);
	const [compared, setCompared] = useState<InventoryVehicleSummary[]>([]);
	const [detail, setDetail] = useState<string | null>(null);
	const output = payload(request);
	const paged = new URLSearchParams(location.search).has('paging');
	if (paged) {
		output.pagination = {
			offset: 0,
			limit: 6,
			returned: Math.min(loadedLimit, output.results.length),
			hasMore: loadedLimit < output.results.length,
			nextOffset: loadedLimit < output.results.length ? loadedLimit : undefined,
		};
		output.results = output.results.slice(0, loadedLimit);
	}
	const state = normalizeSearchPayload(output, {
		fallbackBrand: 'Demo',
		formatterOptions: {
			locale: isRegional ? 'pt-BR' : 'en-US',
			currencyCode,
			distanceUnit: isRegional ? 'km' : 'mi',
		},
	});
	async function change(next: SearchInput) {
		setLoading(true);
		setError(null);
		await new Promise((resolve) => setTimeout(resolve, 200));
		if (new URLSearchParams(location.search).has('fail')) setError('Demo search unavailable');
		else {
			setRequest(next);
			setScroll(0);
			setPage(0);
			setGeneration((value) => value + 1);
		}
		setLoading(false);
	}
	return (
		<RawIntlProvider
			value={createIntl({
				locale: isRegional ? 'pt-BR' : 'en-US',
				messages: isRegional ? pt : en,
			})}
		>
			<div className="p-4">
				<output data-testid="request" className="sr-only">
					{JSON.stringify(request)}
				</output>
				{detail ? (
					<div>
						<h1>Demo vehicle details</h1>
						<p>{detail}</p>
						<button type="button" onClick={() => setDetail(null)}>
							Back to results
						</button>
					</div>
				) : (
					<InventoryBrowser
						brand={isRegional ? { id: 'testmotors', name: 'Example Motors' } : { id: 'demo', name: 'Demo' }}
						currencyCode={currencyCode}
						searchState={state}
						request={request}
						searchLoading={loading}
						searchError={error}
						generation={generation}
						layout={layout}
						onLayoutChange={setLayout}
						page={page}
						onPageChange={setPage}
						scrollLeft={scroll}
						onScrollPosition={saveScroll}
						onView={setDetail}
						onLoadMore={
							paged
								? () => {
										setLoading(true);
										setTimeout(() => {
											setLoadedLimit((limit) => limit + 6);
											setLoading(false);
										}, 100);
									}
								: undefined
						}
						onRequestChange={change}
						onRetry={() => {
							void change({ ...request, bodyStyles: ['SEDAN'] });
						}}
						compared={compared}
						onCompare={(vehicle) =>
							setCompared((previous) =>
								previous.some((v) => v.vehicleKey === vehicle.vehicleKey)
									? previous.filter((v) => v.vehicleKey !== vehicle.vehicleKey)
									: previous.length < 3
										? [...previous, vehicle]
										: previous,
							)
						}
						onRemoveCompared={(key) => setCompared((previous) => previous.filter((v) => v.vehicleKey !== key))}
					/>
				)}
			</div>
		</RawIntlProvider>
	);
}
