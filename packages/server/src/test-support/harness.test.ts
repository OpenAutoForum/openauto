import { afterEach, describe, expect, it } from 'vitest';
import { getActivePack, resetActivePack } from '../pack/active-pack.js';
import { createTestClient } from './harness.js';

afterEach(() => resetActivePack());

describe('createTestClient', () => {
	it('activates the pack, connects and lists the registered tools', async () => {
		const { client, signIn, close } = await createTestClient();
		try {
			expect(getActivePack().config.id).toBe('testmotors');
			expect((await client.listTools()).tools.map((tool) => tool.name)).toContain('get_system_capabilities');
			signIn('cust-test-001');
		} finally {
			await close();
		}
	});

	it('forwards runtime overrides to the activated pack', async () => {
		const { close } = await createTestClient(undefined, { modules: 'inventory' });
		try {
			expect(getActivePack().modules).toEqual(['inventory']);
		} finally {
			await close();
		}
	});
});
