import type { OpenAutoModule } from '@openautoforum/brand-pack';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildInstructions } from './instructions.js';
import { CATALOG_PHOTO_INSTRUCTION } from './lib/posture.js';
import { activatePack, getPackConfig, resetActivePack } from './pack/active-pack.js';
import { testPack } from './test-support/test-pack.js';

const ALL: OpenAutoModule[] = ['serviceScheduler', 'inventory', 'productComparison'];

describe('buildInstructions', () => {
	beforeEach(() => {
		resetActivePack();
		activatePack(testPack, { baseUrl: 'http://localhost:3200' });
	});

	it('includes policy.instructions.all and addenda for every enabled module', () => {
		const text = buildInstructions(getPackConfig(), ALL);
		expect(text).toContain('TEST-POLICY-ALL');
		expect(text).toContain('TEST-POLICY-INVENTORY');
		expect(text).toContain('TEST-POLICY-SCHEDULER');
		expect(text).toContain('TEST-POLICY-COMPARISON');
	});

	it('includes only the addenda of enabled modules', () => {
		const text = buildInstructions(getPackConfig(), ['inventory']);
		expect(text).toContain('TEST-POLICY-ALL');
		expect(text).toContain('TEST-POLICY-INVENTORY');
		expect(text).not.toContain('TEST-POLICY-SCHEDULER');
		expect(text).not.toContain('TEST-POLICY-COMPARISON');
	});

	it('omits the policy section when the pack declares no instructions', () => {
		const config = getPackConfig();
		const bare = { ...config, policy: { ...config.policy, instructions: undefined } };
		const text = buildInstructions(bare, ALL);
		expect(text).not.toContain('PACK POLICY');
		expect(text).toContain('## TOOL-GROUNDED CAPABILITIES');
	});

	it('forbids image search and widget duplication for catalog results when comparison is enabled', () => {
		expect(buildInstructions(getPackConfig(), ALL)).toContain(CATALOG_PHOTO_INSTRUCTION);
		expect(CATALOG_PHOTO_INSTRUCTION).toContain('do not call image search');
		expect(buildInstructions(getPackConfig(), ['inventory'])).not.toContain(CATALOG_PHOTO_INSTRUCTION);
	});

	it('emits sections in a stable order', () => {
		const text = buildInstructions(getPackConfig(), ALL);
		const markers = [
			'You are the Example Motors Assistant',
			'## PACK POLICY',
			'## TOOL-GROUNDED CAPABILITIES',
			'## LANGUAGE',
			'## WIDGET-FIRST BEHAVIOR',
			'## INVENTORY RULES',
			'## COMPARISON RULES',
			'## SCHEDULING RULES',
			'## PRIVACY RULES',
			'## RELIABILITY RULES',
		];
		const indexes = markers.map((marker) => text.indexOf(marker));
		for (const [i, index] of indexes.entries()) expect(index, markers[i]).toBeGreaterThanOrEqual(0);
		expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
	});
});
