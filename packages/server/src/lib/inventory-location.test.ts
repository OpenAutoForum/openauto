import type { Customer } from '@openautoforum/brand-pack';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import zipcodes from 'zipcodes';
import { activatePack, requireProvider, resetActivePack } from '../pack/active-pack.js';
import { testPack } from '../test-support/test-pack.js';
import { resolveInventoryLocation } from './inventory-location.js';
import type { ToolRequestContext } from './request-context.js';

const hostLocation = { latitude: 4.711, longitude: -74.0721 };
const anonymous: ToolRequestContext = { mcpReq: { _meta: { 'openai/userLocation': hostLocation } } };
const signedInAs = (clientId: string, scopes?: string[]): ToolRequestContext => ({
	...anonymous,
	http: { authInfo: { token: 'demo-test', clientId, scopes: scopes ?? [] } },
});
const authenticated = signedInAs('cust-test-001', ['profile']);

describe('inventory location priority', () => {
	beforeEach(() => {
		activatePack(testPack, { baseUrl: 'http://localhost:3200' });
	});

	afterEach(() => {
		vi.restoreAllMocks();
		resetActivePack();
	});

	it('uses the registered ZIP instead of the host location for a signed-in customer', async () => {
		const zip = zipcodes.lookup('10001');
		expect(await resolveInventoryLocation({}, authenticated)).toEqual({
			latitude: zip?.latitude,
			longitude: zip?.longitude,
			source: 'customerProfile',
			postalCode: '10001',
		});
	});

	it('resolves another customer account ZIP while preserving anonymous host estimates', async () => {
		expect(await resolveInventoryLocation({}, signedInAs('cust-test-002', ['profile']))).toMatchObject({
			source: 'customerProfile',
			postalCode: '94105',
		});
		expect(await resolveInventoryLocation({}, anonymous)).toEqual({ ...hostLocation, source: 'userLocation' });
	});

	it('explicit coordinates override both the registered ZIP and an explicit ZIP', async () => {
		expect(await resolveInventoryLocation({ ...hostLocation, postalCode: '94105' }, authenticated)).toEqual({
			...hostLocation,
			source: 'coordinates',
		});
	});

	it('an explicit ZIP overrides the registered ZIP and host location', async () => {
		const zip = zipcodes.lookup('94105');
		expect(await resolveInventoryLocation({ postalCode: '94105' }, authenticated)).toEqual({
			latitude: zip?.latitude,
			longitude: zip?.longitude,
			source: 'postalCode',
		});
	});

	it('keeps anonymous browsing available without loading a customer profile', async () => {
		const loader = vi.spyOn(requireProvider('customers'), 'findById');
		expect(await resolveInventoryLocation({}, anonymous)).toEqual({
			...hostLocation,
			source: 'userLocation',
		});
		expect(loader).not.toHaveBeenCalled();
	});

	it('falls back to the host estimate if the signed-in customer is not found', async () => {
		expect(await resolveInventoryLocation({}, signedInAs('unknown-customer'))).toEqual({
			...hostLocation,
			source: 'userLocation',
		});
	});

	it.each([
		undefined,
		{ street: '', city: 'Springfield', state: 'NY', zipCode: '', country: 'US' },
		{ street: '', city: 'Springfield', state: 'NY', zipCode: '00000', country: 'US' },
		{ street: '', city: 'Exampleville', state: '', zipCode: '10001', country: 'CO' },
	])('falls back safely for an absent or unsupported registered address: %j', async (address) => {
		const customers = requireProvider('customers');
		const customer = (await customers.findById('cust-test-001')) as Customer;
		vi.spyOn(customers, 'findById').mockResolvedValue({ ...customer, address });
		expect(await resolveInventoryLocation({}, authenticated)).toEqual({
			...hostLocation,
			source: 'userLocation',
		});
	});

	it('preserves inventory browsing when optional profile lookup fails', async () => {
		vi.spyOn(requireProvider('customers'), 'findById').mockRejectedValue(new Error('Profile unavailable'));
		expect(await resolveInventoryLocation({}, authenticated)).toEqual({
			...hostLocation,
			source: 'userLocation',
		});
	});

	it('does not replace an invalid explicit ZIP with the customer home ZIP', async () => {
		const loader = vi.spyOn(requireProvider('customers'), 'findById');
		expect(await resolveInventoryLocation({ postalCode: '00000' }, authenticated)).toEqual({
			...hostLocation,
			source: 'userLocation',
		});
		expect(loader).not.toHaveBeenCalled();
	});

	it('allows broad search when neither a registered ZIP nor host coordinates exist', async () => {
		expect(await resolveInventoryLocation({}, { mcpReq: {} })).toBeUndefined();
	});
});
