import { describe, expect, it } from 'vitest';
import { resetActivePack } from '../pack/active-pack.js';
import { testPack } from '../test-support/test-pack.js';
import * as conformance from './index.js';

describe('@openautoforum/server/conformance exports', () => {
	it('exposes createInMemoryClient so packs can test their own tool outputs, signed in, then out', async () => {
		const harness = await conformance.createInMemoryClient(testPack);
		try {
			const { tools } = await harness.client.listTools();
			expect(tools.map((tool) => tool.name)).toContain('get_system_capabilities');
			const customer = (await testPack.providers.customers?.list())?.[0];
			expect(customer).toBeDefined();
			harness.signIn(customer?.id ?? '');
			const result = await harness.client.callTool({ name: 'get_customer_profile', arguments: {} });
			expect(result.isError).toBeFalsy();
			harness.signOut();
			const anonymous = await harness.client.callTool({ name: 'get_customer_profile', arguments: {} });
			expect(anonymous.isError).toBe(true);
		} finally {
			await harness.close();
			resetActivePack();
		}
	});
});
