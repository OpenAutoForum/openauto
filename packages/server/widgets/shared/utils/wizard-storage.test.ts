import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWizardStore } from './wizard-storage.js';

function stubStorage(packId?: string) {
	const store = new Map<string, string>();
	vi.stubGlobal('window', { __OPEN_AUTO_CONFIG__: packId ? { brand: { id: packId } } : undefined });
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => store.set(key, value),
		removeItem: (key: string) => store.delete(key),
	});
	return store;
}

afterEach(() => vi.unstubAllGlobals());

describe('createWizardStore', () => {
	it('prefixes keys with openauto:<packId>', () => {
		const store = stubStorage('samplepack');
		createWizardStore<{ step: number }>('wizard-booking', 'view-1').write({ step: 2 });
		expect([...store.keys()]).toEqual(['openauto:samplepack:wizard-booking:view-1']);
	});

	it('keeps two packs on the same origin apart', () => {
		const store = stubStorage('pack-a');
		createWizardStore<{ step: number }>('wizard-booking', 'view-1').write({ step: 1 });
		vi.stubGlobal('window', { __OPEN_AUTO_CONFIG__: { brand: { id: 'pack-b' } } });
		expect(createWizardStore<{ step: number }>('wizard-booking', 'view-1').read()).toBeNull();
		expect(store.size).toBe(1);
	});

	it('is a no-op without a viewUUID', () => {
		const store = stubStorage('samplepack');
		createWizardStore('wizard-booking', undefined).write({ step: 1 });
		expect(store.size).toBe(0);
	});
});
