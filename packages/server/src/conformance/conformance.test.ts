import type { BrandPack } from '@openautoforum/brand-pack';
import { testPack } from '../test-support/test-pack.js';
import { describeConformance } from './index.js';

describeConformance('testPack', testPack);
// Proves module gating: only comparison scenarios run, and the tool list excludes inventory and scheduler tools.
describeConformance('testPack comparison-only', testPack, { modules: ['productComparison'] });

// A multi-make retailer whose catalog constraint comes from the core retailer posture, not from pack policy.
const { productCatalogConstraint: _packConstraint, ...retailerPolicy } = testPack.config.policy ?? {};
const retailerTestPack: BrandPack = {
	...testPack,
	config: {
		...testPack.config,
		kind: 'retailer',
		makes: ['Example Motors'],
		inventorySnapshot: { asOf: '2026-01-01', listingHost: 'listings.example.com' },
		homeDeliveryCountry: 'US',
		policy: retailerPolicy,
	},
};
describeConformance('testPack retailer', retailerTestPack);
describeConformance('testPack retailer comparison-only', retailerTestPack, { modules: ['productComparison'] });

// A pack without owned-vehicle data: the profile stays, owned-vehicle tools are neither registered nor expected.
describeConformance('testPack without owned vehicles', {
	...testPack,
	config: { ...testPack.config, ownedVehicles: false, modules: ['inventory', 'productComparison'] },
});
