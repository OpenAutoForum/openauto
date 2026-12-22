import type { ComparisonVehicle } from '@openautoforum/standards/comparison';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MCPAppContext, type MCPAppContextValue } from '../shared/hooks/use-mcp-app.js';
import { IntlWrapper } from '../shared/i18n/IntlWrapper.js';
import { VehicleCard } from './components/VehicleCard.js';

vi.mock('react-dom/client', () => ({ createRoot: vi.fn() }));

const context: MCPAppContextValue = {
	app: null,
	isConnected: true,
	error: null,
	toolInput: undefined,
	toolResult: undefined,
	hostContext: { locale: 'en-US' },
	isCancelled: false,
	cancelReason: undefined,
};

const vehicle = {
	vehicleId: '100000000000001',
	make: 'Example Motors',
	model: 'Kestrix',
	modelYear: 2025,
	trimName: 'Touring',
	msrp: 38000,
} as ComparisonVehicle;

function render(card: ComparisonVehicle, locale = 'en-US'): string {
	return renderToString(
		<MCPAppContext.Provider value={{ ...context, hostContext: { locale } }}>
			<IntlWrapper>
				<VehicleCard vehicle={card} categories={[]} focusCategories={[]} />
			</IntlWrapper>
		</MCPAppContext.Provider>,
	).replace(/<!--.*?-->/g, '');
}

beforeEach(() => vi.stubGlobal('window', { __OPEN_AUTO_CONFIG__: { defaultLocale: 'en-US' } }));
afterEach(() => vi.unstubAllGlobals());

describe('comparison card for an asset-less pack', () => {
	it('renders a text fallback and no image when the catalog has no imageUrl', () => {
		const html = render(vehicle);
		expect(html).not.toContain('<img');
		expect(html).toContain('No image');
		expect(html).toContain('2025 Example Motors Kestrix');
	});

	it('renders the image when one is provided', () => {
		expect(render({ ...vehicle, imageUrl: 'https://images.example.com/k.jpg' })).toContain(
			'<img src="https://images.example.com/k.jpg"',
		);
	});

	it.each([
		['en-US', 'No image', 'MSRP'],
		['pt-BR', 'Imagem indisponível', 'Preço sugerido'],
		['es-MX', 'Imagen no disponible', 'Precio sugerido'],
		['fr-FR', 'No image', 'MSRP'],
	])('renders the card copy in %s (unsupported locales fall back to English)', (locale, noImage, price) => {
		const html = render(vehicle, locale);
		expect(html).toContain(noImage);
		expect(html).toContain(price);
	});
});
