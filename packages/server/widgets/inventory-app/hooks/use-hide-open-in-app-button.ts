import { useEffect } from 'react';
import { useMCPApp } from '../../shared/hooks/use-mcp-app.js';
/** Hide ChatGPT's redundant header action; listing links remain inside vehicle details. */
export function useHideOpenInAppButton() {
	const { isConnected, hostContext } = useMCPApp();
	const displayMode = hostContext?.displayMode;

	useEffect(() => {
		if (!isConnected) return;

		let appliedBridge: typeof window.openai;
		let appliedDisplayMode: string | undefined;
		function hideButton() {
			const bridge = window.openai;
			const currentDisplayMode = bridge?.displayMode ?? displayMode;
			if (!bridge?.setOpenInAppUrl || (bridge === appliedBridge && currentDisplayMode === appliedDisplayMode)) return;
			bridge.setOpenInAppUrl({ href: null });
			appliedBridge = bridge;
			appliedDisplayMode = currentDisplayMode;
		}

		hideButton();
		// The ChatGPT extension can become available after the MCP bridge connects.
		window.addEventListener('openai:set_globals', hideButton);
		return () => window.removeEventListener('openai:set_globals', hideButton);
	}, [isConnected, displayMode]);
}
