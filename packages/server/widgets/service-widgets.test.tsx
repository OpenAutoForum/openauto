import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToolOutput } from './shared/index.js';

const { mount } = vi.hoisted(() => ({ mount: vi.fn() }));

vi.mock('react-dom/client', () => ({ createRoot: () => ({ render: mount }) }));
vi.mock('./shared/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('./shared/index.js')>()),
	useToolOutput: vi.fn(),
}));

let vehicleTree: ReactNode;
let serviceTree: ReactNode;

beforeAll(async () => {
	vi.stubGlobal('window', { __OPEN_AUTO_CONFIG__: { locale: 'en-US' } });
	vi.stubGlobal('document', { getElementById: () => ({}) });
	await import('./vehicle-list/index.js');
	vehicleTree = mount.mock.lastCall?.[0];
	await import('./service-list/index.js');
	serviceTree = mount.mock.lastCall?.[0];
});

beforeEach(() => {
	vi.mocked(useToolOutput).mockReturnValue(undefined);
});

afterAll(() => {
	vi.unstubAllGlobals();
});

describe('service widget entry points', () => {
	it('renders the vehicle loading state before the host sends tool output', () => {
		expect(renderToString(vehicleTree)).toContain('Loading your vehicles');
	});

	it('renders the empty vehicle state', () => {
		vi.mocked(useToolOutput).mockReturnValue({ vehicles: [], count: 0 });
		expect(renderToString(vehicleTree)).toContain('No vehicles on file');
	});

	it('renders both registered vehicles', () => {
		vi.mocked(useToolOutput).mockReturnValue({
			count: 2,
			vehicles: [
				{
					vehicleKey: '1SMPL000000000011',
					vin: '1SMPL000000000011',
					make: 'Sample Motors',
					model: 'Kestrix',
					modelYear: '2023',
					isPrimary: true,
					odometer: { value: 14200, uom: 'mi' },
				},
				{
					vehicleKey: '1SMPL000000000012',
					vin: '1SMPL000000000012',
					make: 'Example Auto',
					model: 'Ridgeway',
					modelYear: '2021',
					isPrimary: false,
				},
			],
		});
		const html = renderToString(vehicleTree);
		expect(html).toContain('2023 Sample Motors Kestrix');
		expect(html).toContain('2021 Example Auto Ridgeway');
		expect(html).toContain('14,200 mi');
	});

	it('renders the service loading state before the host sends tool output', () => {
		expect(renderToString(serviceTree)).toContain('Loading');
	});

	it('renders the empty service state', () => {
		vi.mocked(useToolOutput).mockReturnValue({ serviceOperations: [] });
		expect(renderToString(serviceTree)).toContain('No services available');
	});

	it('renders available services', () => {
		vi.mocked(useToolOutput).mockReturnValue({
			serviceOperations: [
				{
					opCodeID: 'OIL-CHANGE',
					opCodeDescription: 'Oil change',
					price: 75,
					laborHours: 1,
				},
			],
		});
		expect(renderToString(serviceTree)).toContain('Oil change');
	});
});
