import type { App } from '@modelcontextprotocol/ext-apps';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createIntl, RawIntlProvider } from 'react-intl';
import { InventoryFilters } from '../../widgets/inventory-app/components/inventory/InventoryFilters.js';
import type { InventoryAppConfig } from '../../widgets/inventory-app/config/app.js';
import { useSearchController } from '../../widgets/inventory-app/hooks/useSearchController.js';
import type { SearchInput } from '../../widgets/inventory-app/types/inventory.js';
import { MCPAppContext, type MCPAppContextValue } from '../../widgets/shared/hooks/use-mcp-app.js';
import en from '../../widgets/shared/i18n/messages/en-US.js';

const intl = createIntl({ locale: 'en-US', messages: en });
const config: InventoryAppConfig = {
	brand: { id: 'testmotors', name: 'Example Motors' },
	tools: { search: 'search_inventory', listing: 'get_inventory_listing' },
	formatter: { locale: 'en-US', currencyCode: 'USD', distanceUnit: 'mi' },
	display: { maxResults: 30 },
};
const payload = (key: string) => ({
	totalResults: 1,
	results: [{ vehicleKey: key, make: 'Example Motors', model: 'Lumora One' }],
	availableFilters: { makes: ['Northgate Motors', 'Example Motors'] },
});
let completePending: (() => void) | undefined;
let defer = false;
let failNext = false;
const pagedPayload = (offset = 0) => ({
	...payload('first'),
	totalResults: 4,
	results: (offset === 0 ? ['first', 'shared'] : ['shared', 'next']).map((vehicleKey) => ({
		vehicleKey,
		make: 'Northgate Motors',
		model: 'Kestrix',
	})),
	pagination: {
		offset,
		limit: 2,
		returned: 2,
		hasMore: offset === 0,
		...(offset === 0 && { nextOffset: 2 }),
	},
});
const calls: SearchInput[] = [];
const metadata: unknown[] = [];
const app = {
	callServerTool: async ({ arguments: args, _meta }: { arguments: SearchInput; _meta?: unknown }) => {
		metadata.push(_meta);
		calls.push(args);
		if (defer)
			await new Promise<void>((resolve) => {
				completePending = resolve;
			});
		if (failNext) {
			failNext = false;
			throw new Error('Simulated search failure');
		}
		return {
			structuredContent: args.offset ? pagedPayload(args.offset) : payload('widget'),
		};
	},
} as unknown as App;

function Controls() {
	const search = useSearchController(config);
	return (
		<>
			<pre data-testid="request">{JSON.stringify(search.searchInput.request)}</pre>
			<pre data-testid="results">{search.searchState.vehicles.map((v) => v.vehicleKey).join(',')}</pre>
			<pre data-testid="loading">{String(search.searchLoading)}</pre>
			<pre data-testid="error">{search.searchError ?? ''}</pre>
			<pre data-testid="generation">{search.searchGeneration}</pre>
			<button type="button" onClick={search.loadMore}>
				Load more
			</button>
			<button
				type="button"
				onClick={() => {
					defer = true;
					search.loadMore();
				}}
			>
				Start pending page
			</button>
			<button
				type="button"
				onClick={() => {
					failNext = true;
					void search.runSearch({ priceMax: 20000 });
				}}
			>
				Fail refinement
			</button>
			<button
				type="button"
				onClick={() => {
					failNext = true;
					search.loadMore();
				}}
			>
				Fail next page
			</button>
			<button type="button" onClick={search.retrySearch}>
				Retry search
			</button>
			<InventoryFilters
				request={search.searchInput.request}
				available={search.searchState.meta.availableFilters}
				disabled={search.searchLoading}
				currencyCode="USD"
				onChange={(request) => {
					void search.runSearch({}, { request });
				}}
			/>
			<button
				type="button"
				onClick={() => {
					defer = true;
					void search.runSearch({ make: 'Example Motors' });
				}}
			>
				Start pending search
			</button>
			<button
				type="button"
				onClick={() => {
					completePending?.();
					defer = false;
				}}
			>
				Complete pending search
			</button>
			<button
				type="button"
				onClick={() => {
					void search.runSearch({});
				}}
			>
				Refresh
			</button>
			<button
				type="button"
				onClick={() => {
					const output = document.querySelector('[data-testid=calls]');
					if (output) output.textContent = JSON.stringify(calls);
					const metaOutput = document.querySelector('[data-testid=metadata]');
					if (metaOutput) metaOutput.textContent = JSON.stringify(metadata);
				}}
			>
				Inspect calls
			</button>
			<pre data-testid="calls" />
			<pre data-testid="metadata" />
		</>
	);
}

function Harness() {
	const [host, setHost] = useState<{
		input: SearchInput;
		output: Record<string, unknown>;
	}>({
		input: { makes: ['Northgate Motors'], models: ['Kestrix'], trims: ['EX'] },
		output: payload('initial'),
	});
	const context: MCPAppContextValue = {
		app,
		isConnected: true,
		error: null,
		toolInput: host.input,
		toolResult: {
			structuredContent: host.output,
			_meta: { 'openai/userLocation': { latitude: 1, longitude: 2 } },
		},
		hostContext: {},
		isCancelled: false,
		cancelReason: undefined,
	};
	return (
		<RawIntlProvider value={intl}>
			<button type="button" onClick={() => setHost({ input: {}, output: payload('all') })}>
				Host all makes
			</button>
			<button
				type="button"
				onClick={() =>
					setHost({
						input: {},
						output: {
							...payload('profile'),
							appliedFilters: { postalCode: '97701' },
						},
					})
				}
			>
				Host profile search
			</button>
			<button
				type="button"
				onClick={() =>
					setHost({
						input: { makes: ['Northgate Motors', 'Example Motors'] },
						output: payload('multi'),
					})
				}
			>
				Host multiple makes
			</button>
			<button
				type="button"
				onClick={() =>
					setHost({
						input: {
							makes: ['Northgate Motors'],
							models: ['Kestrix'],
							maxPrice: 30000,
							postalCode: '97701',
							sortBy: 'PRICE_ASC',
						},
						output: pagedPayload(),
					})
				}
			>
				Host paginated search
			</button>
			<MCPAppContext.Provider value={context}>
				<Controls />
			</MCPAppContext.Provider>
		</RawIntlProvider>
	);
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing root');
createRoot(root).render(<Harness />);
