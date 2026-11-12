import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IntlWrapper } from '../../../shared/i18n/index.js';
import esMxMessages from '../../../shared/i18n/messages/es-MX.js';
import { MCPAppProvider } from '../../../shared/index.js';
import type { InventoryListingDetail, InventoryVehicleSummary } from '../../types/inventory.js';
import { normalizeListingPayload } from '../../utils/normalizeListing.js';
import { VehicleDetailsView } from './VehicleDetailsView.js';

type TestWindow = Window & typeof globalThis & { __OPEN_AUTO_CONFIG__?: { locale?: string } };

function TestVehicleDetailsView({ detail }: { detail: InventoryListingDetail }) {
	const vehicles: InventoryVehicleSummary[] = [
		{
			vehicleKey: detail.vehicleKey,
			statusLabel: detail.statusLabel,
			priceLabel: detail.priceLines[0]?.amountLabel,
			modelYear: detail.modelYear,
			make: detail.make,
			model: detail.model,
			trim: detail.trim,
		},
	];

	return (
		<VehicleDetailsView
			vehicles={vehicles}
			selectedVehicleKey={detail.vehicleKey}
			totalCount={1}
			fallbackBrand={detail.make ?? 'Example Motors'}
			detailState={{
				vehicleKey: detail.vehicleKey,
				detail,
				loading: false,
				error: null,
			}}
			selectedVehicleSummary={vehicles[0]}
			mode="details"
			onSelectVehicle={() => {}}
			onLoadDetail={() => {}}
			onContactDealer={() => {}}
			onContactSubmit={() => {}}
			onOpenExternal={() => {}}
		/>
	);
}

describe('VehicleDetailsView price breakdown localization', () => {
	beforeEach(() => {
		(global as typeof globalThis & { window: TestWindow }).window = {
			__OPEN_AUTO_CONFIG__: { locale: 'es-MX' },
		} as TestWindow;
	});

	afterEach(() => {
		Reflect.deleteProperty(global, 'window');
	});
	it('renders localized labels and currency without duplicating the prefix', () => {
		const detail: InventoryListingDetail = {
			vehicleKey: 'veh-es-mx',
			statusLabel: 'AVAILABLE',
			heroImageUrl: '',
			imageUrls: [],
			modelYear: 2024,
			make: 'Example Motors',
			model: 'Kestrix',
			trim: 'Touring',
			subtitle: 'Gasolina AWD',
			dealerName: 'Distribuidor MX',
			priceHeadline: '$600,000.00 MXN',
			priceLines: [
				{
					label: 'MSRP',
					amountLabel: '$600,000.00 MXN',
					amountValue: 600000,
					emphasis: true,
				},
			],
		};

		// Force es-MX locale via OPEN_AUTO_CONFIG override so IntlWrapper uses
		// the Spanish (Mexico) bundle.
		const html = renderToString(
			<MCPAppProvider name="inventory-details-es-mx-test">
				<IntlWrapper>
					<TestVehicleDetailsView detail={detail} />
				</IntlWrapper>
			</MCPAppProvider>,
		);

		// Price breakdown label should use localized "Precio estimado" prefix.
		expect(html).toContain(esMxMessages['inventory.price.msrpPrefix']);

		// Amount should render as a separate span containing the MXN suffix.
		expect(html).toContain('$600,000.00 MXN');

		// Ensure we don't duplicate the "Precio estimado" text in the amount span.
		const countPrefix = (html.match(new RegExp(esMxMessages['inventory.price.msrpPrefix'], 'g')) || []).length;
		expect(countPrefix).toBe(1);
	});
	it('includes the canonical string year and localizes the header technical summary in Portuguese', () => {
		(global as typeof globalThis & { window: TestWindow }).window.__OPEN_AUTO_CONFIG__ = { locale: 'pt-BR' };
		const detail = normalizeListingPayload(
			{
				vehicleKey: 'testmotors-demo-kestrix',
				modelYear: '2027',
				make: 'Example Motors',
				model: 'Kestrix',
				trim: 'Plus',
				vehicleSpecification: {
					engineTypeDescription: '1.0 SCe flex',
					driveTrain: 'FWD',
					transmission: 'Manual',
				},
			},
			{
				formatterOptions: {
					locale: 'pt-BR',
					currencyCode: 'BRL',
					distanceUnit: 'km',
				},
			},
		);
		expect(detail).not.toBeNull();
		if (!detail) throw new Error('Expected normalized listing');
		const html = renderToString(
			<MCPAppProvider name="detail-pt-identity">
				<IntlWrapper>
					<TestVehicleDetailsView detail={detail} />
				</IntlWrapper>
			</MCPAppProvider>,
		);
		expect(html).toContain('2027 Example Motors Kestrix Plus');
		expect(html).toContain('1.0 SCe flex • Tração dianteira • Manual');
		expect(html).not.toContain('FWD • Manual');
	});

	it('keeps unknown provider drivetrain and transmission descriptions in the header', () => {
		const detail = normalizeListingPayload(
			{
				vehicleKey: 'provider-demo',
				vehicleSpecification: {
					engineTypeDescription: 'Provider engine description',
					driveTrain: 'Provider AWD system',
					transmission: 'Seven-speed dual-clutch',
				},
			},
			{
				formatterOptions: {
					locale: 'es-MX',
					currencyCode: 'MXN',
					distanceUnit: 'km',
				},
			},
		);
		if (!detail) throw new Error('Expected normalized listing');
		const html = renderToString(
			<MCPAppProvider name="detail-provider-description">
				<IntlWrapper>
					<TestVehicleDetailsView detail={detail} />
				</IntlWrapper>
			</MCPAppProvider>,
		);
		expect(html).toContain('Provider engine description • Provider AWD system • Seven-speed dual-clutch');
	});
});
