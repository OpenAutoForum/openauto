import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { OpenAutoModule } from '@openauto/brand-pack';
import { needsCustomerAndDealerTools, servesOwnedVehicles } from '../lib/modules.js';
import { getPackConfig } from '../pack/active-pack.js';
import { registerSchedulingTools } from './appointment-slots.js';
import { registerBookingWizardTools } from './booking-wizard.js';
import { registerCancellationTools } from './cancellation.js';
import { registerCapabilitiesTool } from './capabilities.js';
import { registerComparisonTools } from './comparison.js';
import { registerCustomerVehicleTools } from './customer-vehicle.js';
import { registerDealerTools } from './dealer.js';
import { registerInventorySearchTool } from './inventory.js';
import { registerInventoryListingTool } from './inventory-listing.js';
import { registerServiceOptionsTools } from './service-options.js';
import { registerUpdateWizardTools } from './update-wizard.js';

/** Registers the tools for the enabled modules. */
export function registerAllTools(server: McpServer, modules: readonly OpenAutoModule[]): void {
	registerCapabilitiesTool(server, modules);
	if (needsCustomerAndDealerTools(modules)) {
		registerCustomerVehicleTools(server, {
			ownedVehicles: servesOwnedVehicles(modules, getPackConfig().ownedVehicles),
			scheduler: modules.includes('serviceScheduler'),
		});
		registerDealerTools(server);
	}
	if (modules.includes('inventory')) {
		registerInventoryListingTool(server);
		registerInventorySearchTool(server);
	}
	if (modules.includes('productComparison')) registerComparisonTools(server);
	if (modules.includes('serviceScheduler')) {
		registerServiceOptionsTools(server);
		registerSchedulingTools(server);
		registerBookingWizardTools(server);
		registerCancellationTools(server);
		registerUpdateWizardTools(server);
	}
}
