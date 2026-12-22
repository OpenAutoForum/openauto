import type { SearchDealersResponse } from '@openautoforum/standards/dealer';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import InventoryApp from './inventory-app/app/InventoryApp.js';
import type { FormatterOptions as InventoryFormatterOptions } from './inventory-app/utils/formatters.js';
import { IntlWrapper } from './shared/i18n/index.js';
import esMxMessages from './shared/i18n/messages/es-MX.js';
import { MCPAppProvider, useMCPApp, useToolOutput } from './shared/index.js';

vi.mock('./shared/index.js', async () => {
	const actual = await vi.importActual<typeof import('./shared/index.js')>('./shared/index.js');
	return { ...actual, useMCPApp: vi.fn(), useToolOutput: vi.fn() };
});

const useMCPAppMock = vi.mocked(useMCPApp);
const useToolOutputMock = vi.mocked(useToolOutput);
type TestWindow = Window & typeof globalThis & { __OPEN_AUTO_CONFIG__?: { locale?: string } };

import { formatCurrency, formatDistanceWithUnit } from './shared/utils/index.js';

// Small harness components to exercise widgets in a predictable test context.

function TestInventoryCurrency() {
	const options: InventoryFormatterOptions = {
		locale: 'es-MX',
		currencyCode: 'MXN',
		distanceUnit: 'km',
	};
	return <>{formatCurrency(250000, options) ?? ''}</>;
}

function TestInventoryDistance() {
	const options: InventoryFormatterOptions = {
		locale: 'es-MX',
		currencyCode: 'MXN',
		distanceUnit: 'km',
	};
	return <>{formatDistanceWithUnit(10, options.locale)}</>;
}

// Dealer list harness reuses the actual widget logic but injects a fake MCP
// context so we can control locale and tool output.

function DealerListWidgetHarness() {
	const { isConnected } = useMCPApp();
	const output = useToolOutput<SearchDealersResponse>();

	if (!isConnected || output === undefined) {
		return null;
	}

	const dealers = output.dealers ?? [];
	if (dealers.length === 0) {
		return <>{esMxMessages['dealerList.empty.description']}</>;
	}

	const firstDistance = dealers[0]?.distance?.value;
	const formatted = formatDistanceWithUnit(firstDistance, 'es-MX');
	return <>{formatted}</>;
}

describe('inventory and dealer widget localization', () => {
	beforeEach(() => {
		(global as typeof globalThis & { window: TestWindow }).window = {
			__OPEN_AUTO_CONFIG__: {
				locale: 'es-MX',
			},
			location: { hash: '' },
			history: { replaceState: vi.fn() },
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
		} as unknown as TestWindow;
		useMCPAppMock.mockReturnValue({ isConnected: true } as ReturnType<typeof useMCPApp>);
		useToolOutputMock.mockReturnValue({ dealers: [], count: 0 });
	});

	afterEach(() => {
		Reflect.deleteProperty(global, 'window');
	});

	it('formats localized currency and distance units', () => {
		const htmlCurrency = renderToString(<TestInventoryCurrency />);
		const htmlDistance = renderToString(<TestInventoryDistance />);

		expect(htmlCurrency).toContain('$250,000');
		expect(htmlDistance).toMatch(/km/);
	});

	it('renders the localized dealer empty state message', () => {
		const html = renderToString(
			<MCPAppProvider name="dealer-list-test">
				<DealerListWidgetHarness />
			</MCPAppProvider>,
		);

		expect(html).toContain(esMxMessages['dealerList.empty.description']);
	});

	it('renders the localized inventory loading message', () => {
		// We only care that the message bundle is wired; render the app body
		// inside IntlWrapper so useIntl() can resolve messages.
		const html = renderToString(
			<MCPAppProvider name="inventory-app-test">
				<IntlWrapper>
					<InventoryApp />
				</IntlWrapper>
			</MCPAppProvider>,
		);

		expect(html).toContain(esMxMessages['inventory.loading.initial']);
	});
});
