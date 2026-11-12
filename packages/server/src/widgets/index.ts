import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { OpenAutoModule } from '@openauto/brand-pack';
import { backendMessage } from '../lib/backend-i18n.js';
import { resolveLocale } from '../lib/locale-config.js';
import { needsCustomerAndDealerTools, servesOwnedVehicles } from '../lib/modules.js';
import { getPackConfig } from '../pack/active-pack.js';
import { registerWidgetResource } from './resources.js';

/** Registers the widget resources for the enabled modules, parallel to the tool registration barrel. */
export function registerAllWidgets(server: McpServer, modules: readonly OpenAutoModule[]): void {
	const config = getPackConfig();
	// Resource descriptions are static copy: use the deployment default locale.
	const locale = resolveLocale();
	// CSP sources are origins: drop any path the pack put on an image origin.
	const imageOrigins = [...new Set(config.imageOrigins.map((origin) => new URL(origin).origin))];
	if (modules.includes('inventory')) {
		registerWidgetResource(
			server,
			'inventory-app',
			`Interactive ${config.name} inventory browser showing returned ${config.name} vehicle recommendations as cards with model, trim, price, dealer, distance, availability status, and actions to view details or contact the dealer. The widget supports visual browsing, scrolling, vehicle detail views, and dealer contact flow. Do not list or repeat vehicle specifications, prices, dealer names, or card-by-card summaries already shown in the widget. Complement the widget with brief guidance, comparisons, or refinement suggestions.`,
			{ prefersBorder: false, extraResourceDomains: imageOrigins },
		);
	}
	if (servesOwnedVehicles(modules, config.ownedVehicles)) {
		registerWidgetResource(server, 'vehicle-list', backendMessage('widget.vehicle-list', locale));
	}
	if (needsCustomerAndDealerTools(modules)) {
		registerWidgetResource(server, 'dealer-list', backendMessage('widget.dealer-list', locale));
	}
	if (modules.includes('serviceScheduler')) {
		registerWidgetResource(server, 'service-list', backendMessage('widget.service-list', locale));
		for (const name of ['booking-wizard', 'cancellation-wizard', 'update-wizard'] as const) {
			registerWidgetResource(server, name, backendMessage(`widget.${name}`, locale), { prefersBorder: true });
		}
	}
	if (modules.includes('productComparison')) {
		registerWidgetResource(
			server,
			'product-comparison',
			'Side-by-side vehicle comparison showing cards with badge, image, make/model/year/trim, MSRP, and spec highlights per vehicle. Do not repeat vehicle names, specs, or prices already shown in the widget.',
			{ prefersBorder: false, extraResourceDomains: imageOrigins },
		);
	}
}
