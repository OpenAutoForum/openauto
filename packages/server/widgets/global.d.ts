/**
 * Ambient type for ChatGPT's legacy window.openai global.
 *
 * The toolOutput and toolInput fields are available via the MCP Apps SDK
 * (ontoolresult.structuredContent and ontoolinput.arguments) and should not
 * be read directly. toolResponseMetadata is preserved as a fallback because
 * ChatGPT strips _meta from ontoolresult payloads. The sizing fields are used
 * only as host viewport fallbacks when MCP host context omits them.
 */
declare interface Window {
	openai?: {
		/** Override ChatGPT's external destination; null hides the native header action. */
		setOpenInAppUrl?: (options: { href: string | null }) => void;
		toolResponseMetadata?: unknown;
		theme?: 'light' | 'dark';
		displayMode?: 'inline' | 'fullscreen' | 'pip';
		maxHeight?: number;
		safeArea?: {
			insets?: {
				top?: number;
				right?: number;
				bottom?: number;
				left?: number;
			};
			/** @deprecated Flat layout used in earlier ChatGPT versions */
			top?: number;
			/** @deprecated Flat layout used in earlier ChatGPT versions */
			right?: number;
			/** @deprecated Flat layout used in earlier ChatGPT versions */
			bottom?: number;
			/** @deprecated Flat layout used in earlier ChatGPT versions */
			left?: number;
		};
		userAgent?: {
			device?: {
				type?: 'mobile' | 'desktop';
				platform?: 'web' | 'desktop' | 'mobile';
				os?: string;
			};
			capabilities?: {
				hover?: boolean;
				touch?: boolean;
			};
		};
	};
}

/**
 * Ambient module declaration for CSS imports, allowing TypeScript to understand
 * imports of CSS files in the widget code.
 */
declare module '*.css';
