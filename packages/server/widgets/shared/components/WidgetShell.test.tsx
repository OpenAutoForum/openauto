import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MCPAppContext, type MCPAppContextValue } from '../hooks/use-mcp-app.js';
import { PackNotice, WidgetShell } from './WidgetShell.js';

vi.mock('react-dom/client', () => ({ createRoot: vi.fn() }));

const notices = {
	widget: {
		'en-US': 'Sample Brand is fictional demo data.',
		'pt-BR': 'Sample Brand é um dado fictício de demonstração.',
	},
};

function stubConfig(brand: Record<string, unknown>, extra: Record<string, unknown> = {}) {
	vi.stubGlobal('window', {
		__OPEN_AUTO_CONFIG__: { brand: { id: 'sample', name: 'Sample Brand', ...brand }, ...extra },
	});
}

function render(node: React.ReactNode, hostLocale?: string): string {
	const context: MCPAppContextValue = {
		app: null,
		isConnected: true,
		error: null,
		toolInput: undefined,
		toolResult: undefined,
		hostContext: hostLocale ? { locale: hostLocale } : undefined,
		isCancelled: false,
		cancelReason: undefined,
	};
	return renderToString(<MCPAppContext.Provider value={context}>{node}</MCPAppContext.Provider>);
}

afterEach(() => vi.unstubAllGlobals());

describe('PackNotice', () => {
	it('PackNotice renders notices.widget in the conversation locale with fallback', () => {
		stubConfig({ notices, defaultLocale: 'en-US' }, { defaultLocale: 'en-US' });
		expect(render(<PackNotice />, 'pt-BR')).toContain('Sample Brand é um dado fictício de demonstração.');
		expect(render(<PackNotice />, 'en-US')).toContain('Sample Brand is fictional demo data.');
		// es-MX is missing: falls back to the pack default locale.
		expect(render(<PackNotice />, 'es-MX')).toContain('Sample Brand is fictional demo data.');
	});

	it('falls back to the first available value when neither locale nor default has one', () => {
		stubConfig({ notices: { widget: { 'pt-BR': 'Somente em português.' } }, defaultLocale: 'en-US' });
		const html = render(<PackNotice />, 'en-US');
		expect(html).toContain('Somente em português.');
		expect(html).not.toContain('undefined');
	});

	it('renders nothing without a widget notice', () => {
		stubConfig({ notices: {} });
		expect(render(<PackNotice />, 'en-US')).toBe('');
		stubConfig({});
		expect(render(<PackNotice />, 'en-US')).toBe('');
	});

	it('WidgetShell appends the pack notice after its children', () => {
		stubConfig({ notices, defaultLocale: 'en-US' });
		const html = render(
			<WidgetShell>
				<span>child</span>
			</WidgetShell>,
			'en-US',
		);
		expect(html.indexOf('child')).toBeLessThan(html.indexOf('Sample Brand is fictional demo data.'));
		expect(html).toContain('role="note"');
	});
});
