interface BrandCssTokens {
	light: Record<string, string>;
	dark: Record<string, string>;
}

interface OpenAutoWindowConfig {
	brand: {
		id: string;
		name: string;
		theme: {
			primaryColor?: string;
			accentColor?: string;
			css: BrandCssTokens;
		};
	};
}

function readWindowConfig(): OpenAutoWindowConfig | null {
	if (typeof window === 'undefined') return null;
	return ((window as unknown as Record<string, unknown>).__OPEN_AUTO_CONFIG__ as OpenAutoWindowConfig) ?? null;
}

/**
 * Applies brand CSS custom properties from `window.__OPEN_AUTO_CONFIG__` to
 * `document.documentElement`. Called by MCPAppProvider on every host context
 * change so all widgets get brand tokens automatically.
 *
 * Selects the light or dark token set based on the host-reported theme.
 * Activates vars like `--brand`, `--brand-cta-bg`, `--brand-cta-fg`,
 * `--brand-cta-bg-hover` that are defined in the pack's theme.css but
 * otherwise never reach the CSS layer.
 */
export function applyBrandTokens(theme: 'light' | 'dark'): void {
	const config = readWindowConfig();
	if (!config?.brand?.theme?.css) return;

	const cssVars = theme === 'dark' ? config.brand.theme.css.dark : config.brand.theme.css.light;

	// Host info/focus colors are defaults; interactive accents follow the active brand.
	// A brand may configure its UI accent independently of its primary/CTA color.
	const accent = cssVars['--brand-ui-accent'];
	const accentTokens: Record<string, string> = accent
		? {
				'--brand-ui-accent': accent,
				'--color-background-info': accent,
				'--color-border-info': accent,
				'--color-text-info': accent,
				'--color-ring-primary': accent,
			}
		: {};
	// theme.primaryColor is the brand fill unless the pack's CSS tokens set it explicitly.
	const { primaryColor } = config.brand.theme;
	const baseTokens: Record<string, string> = primaryColor
		? { '--brand': primaryColor, '--brand-cta-bg': primaryColor, '--brand-cta-fg': '#ffffff' }
		: {};
	const root = document.documentElement;
	for (const [property, value] of Object.entries({
		...baseTokens,
		...accentTokens,
		...cssVars,
	})) {
		root.style.setProperty(property, value);
	}
}
