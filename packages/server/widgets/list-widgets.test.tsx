import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { IntlProvider } from 'react-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DealerCard, DealerListWidgetContent } from './dealer-list/index.js';
import { ServiceCard, ServiceListWidgetContent } from './service-list/index.js';
import { MCPAppContext, type MCPAppContextValue } from './shared/hooks/use-mcp-app.js';
import listMessages from './shared/i18n/list-messages.js';
import enUS from './shared/i18n/messages/en-US.js';
import esMX from './shared/i18n/messages/es-MX.js';
import ptBR from './shared/i18n/messages/pt-BR.js';
import { VehicleCard, VehicleListWidgetContent } from './vehicle-list/index.js';

vi.mock('react-dom/client', () => ({ createRoot: vi.fn() }));

const catalogs = { 'en-US': enUS, 'es-MX': esMX, 'pt-BR': ptBR };
let context: MCPAppContextValue;
const vehicle = {
	vehicleKey: 'SAMPLE-DEMO',
	vin: '1SMPL000000000001',
	modelYear: '2025',
	make: 'Sample Motors',
	model: 'Kestrix',
	isPrimary: true,
	color: 'Preto',
	odometer: { value: 10000, uom: 'km' },
};
const service = {
	opCodeID: 'OIL',
	opCodeDescription: 'Troca de óleo',
	price: 299.9,
	laborHours: 1.5,
	maintenance: true,
};
const dealer = {
	dealerId: 'demo',
	dealerName: 'Sample Demo Dealer',
	distance: { value: 8, uom: 'km' },
	contactDetails: '+551100000000',
	address: 'São Paulo',
};

function render(content: ReactNode, locale: keyof typeof catalogs = 'pt-BR') {
	// react-intl v6 carries React 18 types; the widgets use React 19.
	const Provider = IntlProvider as unknown as (props: {
		locale: string;
		messages: Record<string, string>;
		children: ReactNode;
	}) => ReactNode;
	return renderToString(
		<MCPAppContext.Provider value={context}>
			<Provider locale={locale} messages={{ ...catalogs[locale], ...listMessages[locale] }}>
				{content}
			</Provider>
		</MCPAppContext.Provider>,
	)
		.replace(/<!--.*?-->/g, '')
		.replace(/\u00a0/g, ' ');
}

function output(data: Record<string, unknown>) {
	context.toolResult = { structuredContent: data };
}

beforeEach(() => {
	vi.stubGlobal('window', {
		__OPEN_AUTO_CONFIG__: {
			brand: {
				id: 'sample',
				defaultLocale: 'pt-BR',
				market: {
					country: 'BR',
					currency: 'BRL',
					distanceUnit: 'km',
					timezone: 'America/Sao_Paulo',
					defaultLocale: 'pt-BR',
				},
			},
			market: {
				country: 'BR',
				currency: 'BRL',
				distanceUnit: 'km',
				timezone: 'America/Sao_Paulo',
				defaultLocale: 'pt-BR',
			},
		},
	});
	context = {
		app: null,
		isConnected: true,
		error: null,
		toolInput: undefined,
		toolResult: undefined,
		hostContext: { locale: 'pt-BR' },
		isCancelled: false,
		cancelReason: undefined,
	};
});
afterEach(() => vi.unstubAllGlobals());

describe('real scheduler list components', () => {
	it('renders BRL cents, localized labor and maintenance labels', () => {
		const html = render(<ServiceCard service={service} />);
		expect(html).toContain('R$ 299,90');
		expect(html).toContain('Manutenção');
		expect(html).toContain('Preço estimado');
		expect(html).toContain('Mão de obra');
		expect(html).toContain('1,5');
		expect(html).toContain('hora');
	});

	it('preserves raw kilometer and mile odometers, ignoring stale display text', () => {
		expect(
			render(
				<VehicleCard
					vehicle={{
						...vehicle,
						odometer: { ...vehicle.odometer, display: '6,214 mi' },
					}}
				/>,
			),
		).toContain('10.000 km');
		expect(render(<VehicleCard vehicle={{ ...vehicle, odometer: { value: 10000, uom: 'mi' } }} />)).toContain(
			'10.000 mi',
		);
		expect(render(<VehicleCard vehicle={vehicle} />)).toContain('Consultar serviços para 2025 Sample Motors Kestrix');
	});

	it('preserves distance source units instead of inferring them from language', () => {
		expect(render(<DealerCard dealer={dealer} />)).toContain('8 km');
		expect(render(<DealerCard dealer={{ ...dealer, distance: { value: 8, uom: 'mi' } }} />)).toMatch(/8 (mi|milhas)/);
		expect(render(<DealerCard dealer={dealer} />)).toContain('Ligar para Sample Demo Dealer');
	});

	it('uses explicit intervalKilometers without double conversion', () => {
		output({
			vehicleMaintenanceInterval: {
				intervalMileage: 10000 / 1.609344,
				intervalKilometers: 10000,
			},
			servicesAtClosestIntervals: [
				{
					intervalMileage: 10000 / 1.609344,
					intervalKilometers: 10000,
					serviceOperations: [service],
				},
			],
		});
		const html = render(<ServiceListWidgetContent />);
		expect(html).toContain('intervalo de manutenção de 10.000 km');
		expect(html).toContain('Aos 10.000 km');
		expect(html).not.toContain('16.093');
	});

	it('converts legacy mile intervals rather than relabeling them as km', () => {
		output({
			servicesAtClosestIntervals: [{ intervalMileage: 10000, serviceOperations: [service] }],
		});
		const html = render(<ServiceListWidgetContent />);
		expect(html).toMatch(/Aos 16\.09[34] km/);
		expect(html).not.toContain('Aos 10.000 km');
	});

	it('keeps BRL and kilometer market when the host speaks English', () => {
		context.hostContext = { locale: 'en-US' };
		expect(render(<ServiceCard service={service} />, 'en-US')).toMatch(/R\$\s?299\.90/);
		expect(render(<VehicleCard vehicle={vehicle} />, 'en-US')).toContain('10,000 km');
		expect(render(<DealerCard dealer={dealer} />, 'en-US')).toContain('8 km');
		output({
			servicesAtClosestIntervals: [
				{
					intervalMileage: 10000 / 1.609344,
					intervalKilometers: 10000,
					serviceOperations: [service],
				},
			],
		});
		expect(render(<ServiceListWidgetContent />, 'en-US')).toContain('At 10,000 km');
	});

	it.each([
		[
			'services',
			<ServiceListWidgetContent key="services" />,
			{ serviceOperations: [] },
			'Carregando serviços',
			'Nenhum serviço disponível',
		],
		[
			'vehicles',
			<VehicleListWidgetContent key="vehicles" />,
			{ vehicles: [] },
			'Carregando seus veículos',
			'Nenhum veículo cadastrado',
		],
		[
			'dealers',
			<DealerListWidgetContent key="dealers" />,
			{ dealers: [] },
			'Procurando concessionárias',
			'Nenhuma concessionária encontrada',
		],
	])('localizes %s loading, empty and safe error states', (_name, component, empty, loading, emptyTitle) => {
		expect(render(component)).toContain(loading);
		output(empty);
		expect(render(component)).toContain(emptyTitle);
		context.toolResult = {
			isError: true,
			content: [{ text: 'SECRET backend failure' }],
		};
		const html = render(component);
		expect(html).toContain('Não foi possível carregar esta lista');
		expect(html).toContain('role="alert"');
		expect(html).not.toContain('SECRET');
	});

	it('localizes plural counts for each list', () => {
		output({
			serviceOperations: [service, { ...service, opCodeID: 'FILTER' }],
		});
		expect(render(<ServiceListWidgetContent />)).toContain('2 serviços');
		output({ vehicles: [vehicle], count: 1 });
		expect(render(<VehicleListWidgetContent />)).toContain('1 veículo');
		output({ dealers: [dealer], count: 2 });
		expect(render(<DealerListWidgetContent />)).toContain('2 concessionárias encontradas');
	});

	it('localizes Spanish loading and hides connection/cancellation details', () => {
		expect(render(<VehicleListWidgetContent />, 'es-MX')).toContain('Cargando tus vehículos');
		context.error = new Error('SECRET connection');
		expect(render(<DealerListWidgetContent />, 'es-MX')).toContain('No se pudo cargar esta lista');
		context.error = null;
		context.isCancelled = true;
		context.cancelReason = 'SECRET cancellation';
		const html = render(<ServiceListWidgetContent />);
		expect(html).toContain('Não foi possível carregar esta lista');
		expect(html).not.toContain('SECRET');
	});
});
