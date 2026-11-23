/**
 * MCP App Hook & Context
 *
 * Central hook that creates and manages the MCP Apps lifecycle.
 * Provides a React context for child components to access tool data,
 * host context (theme, locale, display mode), and the App instance.
 *
 * Architecture:
 *   MCPAppProvider (wraps widget tree)
 *     -> useApp() from @modelcontextprotocol/ext-apps/react
 *     -> Applies host CSS variables/theme/fonts via low-level style helpers
 *     -> Captures toolInput, toolResult, hostContext in React state
 *     -> Provides everything via MCPAppContext
 *
 *   useMCPApp() -- reads from context (throws if no provider)
 *   useMCPAppContext() -- reads from context (returns null if no provider)
 *
 * Note: We intentionally DO NOT use useHostStyles() from the SDK because it
 * overwrites app.onhostcontextchanged, conflicting with our own handler that
 * captures host context into React state. Instead, we call the low-level
 * applyDocumentTheme / applyHostStyleVariables / applyHostFonts directly
 * from within our single onhostcontextchanged handler.
 *
 * @see https://github.com/modelcontextprotocol/ext-apps/blob/main/src/react/useApp.tsx
 */

import type {
	App,
	McpUiHostContext,
	McpUiToolInputNotification,
	McpUiToolResultNotification,
} from '@modelcontextprotocol/ext-apps';
import { applyDocumentTheme, applyHostFonts, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps';
import { useApp } from '@modelcontextprotocol/ext-apps/react';
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { normalizeLocale } from '../../../src/lib/locale-shared.js';
import { applyBrandTokens } from '../utils/brand-tokens.js';
import { resolveWidgetLocale } from './use-display-mode.js';

/* ============================================
   Types
   ============================================ */

/** Tool result with structuredContent and optional _meta */
interface ToolResult {
	structuredContent?: Record<string, unknown>;
	content?: unknown[];
	isError?: boolean;
	_meta?: Record<string, unknown>;
}

/** Full context exposed to child components */
export interface MCPAppContextValue {
	/** The connected App instance (null during init) */
	app: App | null;
	/** Whether the App has connected to the host */
	isConnected: boolean;
	/** Connection error, if any */
	error: Error | null;
	/** Tool input arguments (from ontoolinput handler) */
	toolInput: Record<string, unknown> | undefined;
	/** Tool result (from ontoolresult handler) */
	toolResult: ToolResult | undefined;
	/** Host context: theme, locale, displayMode, styles, etc. */
	hostContext: McpUiHostContext | undefined;
	/** Whether the tool invocation was cancelled by the host */
	isCancelled: boolean;
	/** Optional reason for cancellation */
	cancelReason: string | undefined;
}

/* ============================================
   Context
   ============================================ */

export const MCPAppContext = createContext<MCPAppContextValue | null>(null);

/* ============================================
   Style helpers
   ============================================ */

/**
 * Apply all host styling (theme, CSS variables, fonts) from a host context object.
 * Called both for initial context and on subsequent changes.
 */
function applyHostStyles(ctx: McpUiHostContext): void {
	if (ctx.theme) {
		applyDocumentTheme(ctx.theme);
		applyBrandTokens(ctx.theme);
	}
	if (ctx.styles?.variables) {
		applyHostStyleVariables(ctx.styles.variables);
	}
	if (ctx.styles?.css?.fonts) {
		applyHostFonts(ctx.styles.css.fonts);
	}
}

/**
 * Apply safe area insets from host context as CSS custom properties.
 * Devices with notches, rounded corners, or constrained viewports
 * report insets that widgets should respect for proper padding.
 */
function applySafeAreaInsets(ctx: McpUiHostContext): void {
	// Type assertion: safeAreaInsets is not yet declared in McpUiHostContext
	// as of @modelcontextprotocol/ext-apps@1.7.2. Remove when the SDK adds it.
	const insets = (ctx as Record<string, unknown>).safeAreaInsets as
		| { top?: number; right?: number; bottom?: number; left?: number }
		| undefined;
	if (!insets) return;

	const root = document.documentElement;
	root.style.setProperty('--safe-area-top', `${insets.top ?? 0}px`);
	root.style.setProperty('--safe-area-right', `${insets.right ?? 0}px`);
	root.style.setProperty('--safe-area-bottom', `${insets.bottom ?? 0}px`);
	root.style.setProperty('--safe-area-left', `${insets.left ?? 0}px`);
}

/* ============================================
   Provider
   ============================================ */

interface MCPAppProviderProps {
	/** Widget name (used as appInfo.name) */
	name: string;
	/** Widget version */
	version?: string;
	children: ReactNode;
}

/**
 * Wraps the widget tree with MCP Apps lifecycle management.
 *
 * Creates an App instance, connects to the host, and provides
 * tool data + host context to all child components via React context.
 *
 * Usage (in widget entry point):
 * ```tsx
 * <MCPAppProvider name="booking-wizard">
 *   <IntlWrapper>
 *     <BookingWizard />
 *   </IntlWrapper>
 * </MCPAppProvider>
 * ```
 */
export function MCPAppProvider({ name, version = '1.0.0', children }: MCPAppProviderProps) {
	const [toolInput, setToolInput] = useState<Record<string, unknown> | undefined>(undefined);
	const [toolResult, setToolResult] = useState<ToolResult | undefined>(undefined);
	const [hostContext, setHostContext] = useState<McpUiHostContext | undefined>(undefined);
	const [isCancelled, setIsCancelled] = useState(false);
	const [cancelReason, setCancelReason] = useState<string | undefined>(undefined);

	const latestHostLocale = useRef<string | undefined>(undefined);
	const conversationLocale = useRef<string | undefined>(undefined);

	const onAppCreated = (app: App) => {
		console.log(`[MCP:${name}] onAppCreated`);
		// One boundary for every widget call, including restored sessions and retries.
		// Read the latest host locale at call time, not from a stale React closure.
		const callServerTool = app.callServerTool.bind(app);
		app.callServerTool = (params, options) => {
			const config = (
				window as unknown as {
					__OPEN_AUTO_CONFIG__?: { locale?: string; defaultLocale?: string };
				}
			).__OPEN_AUTO_CONFIG__;
			const locale = resolveWidgetLocale(
				config?.locale,
				latestHostLocale.current ?? app.getHostContext()?.locale,
				config?.defaultLocale,
				conversationLocale.current,
			);
			return callServerTool(
				{
					...params,
					_meta: {
						...params._meta,
						'openai/locale': locale,
						...(conversationLocale.current && {
							'openauto/conversationLocale': conversationLocale.current,
						}),
					},
				},
				options,
			);
		};

		app.ontoolinput = (params: McpUiToolInputNotification['params']) => {
			console.log(`[MCP:${name}] ontoolinput`, params.arguments ? Object.keys(params.arguments) : 'no args');
			// Reset cancellation state for new tool invocations
			setIsCancelled(false);
			setCancelReason(undefined);
			conversationLocale.current = normalizeLocale(params.arguments?.conversationLocale);
			setToolInput(params.arguments);
		};

		app.ontoolresult = (params: McpUiToolResultNotification['params']) => {
			// Log key diagnostics. ChatGPT strips _meta from ontoolresult,
			// so we check both the MCP path and the legacy global.
			console.log(`[MCP:${name}] ontoolresult`, {
				hasStructuredContent: !!params.structuredContent,
				isError: !!params.isError,
				hasMeta: !!(params as Record<string, unknown>)._meta,
			});
			conversationLocale.current =
				normalizeLocale(
					(params.structuredContent as { conversationLocale?: unknown } | undefined)?.conversationLocale,
				) ?? conversationLocale.current;
			setToolResult(params as ToolResult);
		};

		// Single handler for host context: captures state AND applies styles.
		// We do NOT use useHostStyles() from the SDK because it would overwrite
		// this handler (last assignment wins on app.onhostcontextchanged).
		app.onhostcontextchanged = (ctx: McpUiHostContext) => {
			console.log(`[MCP:${name}] onhostcontextchanged`, {
				theme: ctx.theme,
				locale: ctx.locale,
			});
			if (ctx.locale !== undefined) latestHostLocale.current = ctx.locale;
			setHostContext((prev) => (prev ? { ...prev, ...ctx } : ctx));
			applyHostStyles(ctx);
			applySafeAreaInsets(ctx);
		};

		app.ontoolcancelled = (params) => {
			console.log(`[MCP:${name}] ontoolcancelled`, params.reason);
			app.sendLog({
				level: 'warning',
				data: `[${name}] tool cancelled: ${params.reason ?? 'no reason'}`,
				logger: name,
			});
			setIsCancelled(true);
			setCancelReason(params.reason);
		};

		app.onteardown = async () => {
			console.log(`[MCP:${name}] onteardown`);
			app.sendLog({ level: 'info', data: `[${name}] teardown`, logger: name });
			// The host is about to destroy this view. Return promptly so the host
			// can proceed. Our widgets don't maintain long-running async operations
			// outside React's lifecycle, so there's nothing to abort here.
			return {};
		};
	};

	const { app, isConnected, error } = useApp({
		appInfo: { name, version },
		capabilities: {},
		onAppCreated,
		autoResize: false,
	});

	// Apply brand tokens on mount from window.__OPEN_AUTO_CONFIG__.
	// In production the host context change path overwrites these with the
	// correct theme. In dev (no MCP host), this is the only opportunity.
	useEffect(() => {
		applyBrandTokens('light');
	}, []);

	// Apply initial host styles once after connection.
	// onhostcontextchanged only fires on *changes*, not the initial value,
	// so we need to capture + apply the initial context separately.
	const initialApplied = useRef(false);

	useEffect(() => {
		if (!app || !isConnected || initialApplied.current) {
			return;
		}

		const initialContext = app.getHostContext();
		if (initialContext) {
			initialApplied.current = true;
			setHostContext(initialContext);
			applyHostStyles(initialContext);
			applySafeAreaInsets(initialContext);
		}

		// Log connection info via app.sendLog for host-visible structured logging,
		// plus console.log as fallback for iframe devtools.
		const hostCaps = app.getHostCapabilities();
		const connectionInfo = {
			hasInitialContext: !!initialContext,
			hostCapabilities: hostCaps,
			hostVersion: app.getHostVersion(),
		};
		console.log(`[MCP:${name}] connected`, connectionInfo);
		app.sendLog({
			level: 'info',
			data: `[${name}] connected`,
			logger: name,
		});

		// Log approved CSP domains for debugging widget rendering failures.
		// If our CDN domain was stripped from the approved list, widget JS/CSS
		// won't load — this log makes the root cause immediately visible.
		const approvedCsp = hostCaps?.sandbox?.csp;
		if (approvedCsp) {
			const cspInfo = {
				approvedConnectDomains: approvedCsp.connectDomains ?? [],
				approvedResourceDomains: approvedCsp.resourceDomains ?? [],
			};
			console.log(`[MCP:${name}] host approved CSP`, cspInfo);
			app.sendLog({
				level: 'info',
				data: JSON.stringify(cspInfo),
				logger: name,
			});
		} else {
			console.warn(`[MCP:${name}] no sandbox CSP in host capabilities — CDN resources may be blocked`);
			app.sendLog({
				level: 'warning',
				data: `[${name}] no sandbox CSP in host capabilities — CDN resources may be blocked`,
				logger: name,
			});
		}
	}, [app, isConnected, name]);

	const value: MCPAppContextValue = {
		app,
		isConnected,
		error,
		toolInput,
		toolResult,
		hostContext,
		isCancelled,
		cancelReason,
	};

	return <MCPAppContext.Provider value={value}>{children}</MCPAppContext.Provider>;
}

/* ============================================
   Consumer hooks
   ============================================ */

/**
 * Access the MCP App context. Throws if called outside MCPAppProvider.
 */
export function useMCPApp(): MCPAppContextValue {
	const ctx = useContext(MCPAppContext);
	if (!ctx) {
		throw new Error('useMCPApp must be used within <MCPAppProvider>');
	}
	return ctx;
}

/**
 * Access the MCP App context, or null if not within a provider.
 * Use this in hooks that need to support both MCP and legacy modes
 * during the migration period.
 */
export function useMCPAppContext(): MCPAppContextValue | null {
	return useContext(MCPAppContext);
}
