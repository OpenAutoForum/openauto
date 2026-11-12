import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IntlWrapper } from '../../../shared/i18n/index.js';
import { MCPAppProvider } from '../../../shared/index.js';
import { EmptyState } from './EmptyState.js';

type TestWindow = Window & typeof globalThis & { __OPEN_AUTO_CONFIG__?: { locale?: string } };

describe('EmptyState', () => {
	beforeEach(() => {
		(global as typeof globalThis & { window: TestWindow }).window = {
			__OPEN_AUTO_CONFIG__: { locale: 'en-US' },
		} as TestWindow;
	});

	afterEach(() => {
		Reflect.deleteProperty(global, 'window');
	});

	it('shows a brand-specific message when brandName is provided', () => {
		const html = renderToString(
			<MCPAppProvider name="empty-state-brand-test">
				<IntlWrapper>
					<EmptyState brandName="Example Motors" />
				</IntlWrapper>
			</MCPAppProvider>,
		);
		expect(html).toContain('No Example Motors vehicles matched');
	});

	it('shows a neutral message when brandName is omitted', () => {
		const html = renderToString(
			<MCPAppProvider name="empty-state-neutral-test">
				<IntlWrapper>
					<EmptyState />
				</IntlWrapper>
			</MCPAppProvider>,
		);
		expect(html).toContain('No vehicles matched your search criteria.');
		expect(html).not.toContain('undefined');
	});
});
