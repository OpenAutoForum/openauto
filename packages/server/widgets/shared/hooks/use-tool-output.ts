import { useMCPAppContext } from './use-mcp-app.js';

/**
 * Get the tool output data passed to this widget.
 * Data comes from structuredContent in the ontoolresult notification (visible to model).
 */
export function useToolOutput<T = unknown>(): T | undefined {
	const mcp = useMCPAppContext();
	return mcp?.toolResult?.structuredContent as T | undefined;
}

/**
 * Get the tool input (arguments) that triggered this widget.
 * Data comes from the ontoolinput notification arguments.
 */
export function useToolInput<T = unknown>(): T | undefined {
	const mcp = useMCPAppContext();
	return mcp?.toolInput as T | undefined;
}

/**
 * Get the tool response metadata passed to this widget.
 * Data comes from _meta in the tool response (NOT visible to model).
 * Use this for PII or sensitive data that the widget needs but the model shouldn't see.
 *
 * Falls back to window.openai.toolResponseMetadata because ChatGPT strips _meta
 * from the ontoolresult payload (observed with ext-apps@1.0.1; unverified with
 * @1.7.2). Until confirmed fixed, this fallback is required.
 */
export function useToolResponseMetadata<T = unknown>(): T | undefined {
	const mcp = useMCPAppContext();
	const mcpValue = mcp?.toolResult?._meta as T | undefined;
	if (mcpValue !== undefined) {
		return mcpValue;
	}
	// ChatGPT strips _meta from ontoolresult (observed ext-apps@1.0.1; re-test with @1.7.2).
	// Remove this fallback once confirmed fixed on the host side.
	return window.openai?.toolResponseMetadata as T | undefined;
}
