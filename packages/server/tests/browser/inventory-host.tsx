import type { App } from '@modelcontextprotocol/ext-apps';
import { useRef, useState } from 'react';
import InventoryApp from '../../widgets/inventory-app/app/InventoryApp.js';
import { MCPAppContext, type MCPAppContextValue } from '../../widgets/shared/hooks/use-mcp-app.js';

/** Production app against a deterministic host bridge, including delayed fullscreen acknowledgement. */
export function InventoryHostFixture() {
	const [mode, setMode] = useState<'inline' | 'fullscreen'>('inline');
	const [calls, setCalls] = useState<string[]>([]);
	const [messages, setMessages] = useState<unknown[]>([]);
	const failNextMessage = useRef(false);
	const rejectNextMessage = useRef(false);
	const completeFullscreen = useRef<(() => void) | null>(null);
	const [toolResult] = useState(() => ({
		structuredContent: {
			totalResults: 2,
			results: ['first', 'second'].map((vehicleKey, index) => ({
				vehicleKey,
				stockNumber: vehicleKey,
				make: 'Demo',
				model: `Vehicle ${index + 1}`,
				modelYear: '2025',
				productState: 'NEW',
				inventoryStatus: 'AVAILABLE',
			})),
		},
	}));
	const [app] = useState(
		() =>
			({
				requestDisplayMode: async ({ mode: next }: { mode: 'inline' | 'fullscreen' }) => {
					setCalls((previous) => [...previous, next]);
					if (next === 'fullscreen')
						await new Promise<void>((resolve) => {
							completeFullscreen.current = () => {
								setMode('fullscreen');
								resolve();
							};
						});
					else setMode('inline');
					return { mode: next };
				},
				sendMessage: async (message: unknown) => {
					if (failNextMessage.current) {
						failNextMessage.current = false;
						throw new Error('Demo message failure');
					}
					if (rejectNextMessage.current) {
						rejectNextMessage.current = false;
						return { isError: true };
					}
					setMessages((previous) => [...previous, message]);
					return {};
				},
				callServerTool: async () => ({ structuredContent: {} }),
				updateModelContext: async () => ({}),
			}) as unknown as App,
	);
	const context: MCPAppContextValue = {
		app,
		isConnected: true,
		error: null,
		toolInput: undefined,
		toolResult,
		hostContext: { displayMode: mode },
		isCancelled: false,
		cancelReason: undefined,
	};
	return (
		<MCPAppContext.Provider value={context}>
			<output hidden data-testid="host-messages">
				{JSON.stringify(messages)}
			</output>
			<button
				type="button"
				hidden
				data-testid="host-fail-next-message"
				onClick={() => {
					failNextMessage.current = true;
				}}
			>
				Fail next host message
			</button>
			<button
				type="button"
				hidden
				data-testid="host-reject-next-message"
				onClick={() => {
					rejectNextMessage.current = true;
				}}
			>
				Reject next host message
			</button>
			<output data-testid="host-mode">{mode}</output>
			<output data-testid="host-mode-calls">{JSON.stringify(calls)}</output>
			{/* Host controls are external to the widget; tests activate them as host events. */}
			<button
				type="button"
				hidden
				data-testid="host-complete-fullscreen"
				onClick={() => completeFullscreen.current?.()}
			>
				Complete host fullscreen
			</button>
			<button type="button" hidden data-testid="host-close-fullscreen" onClick={() => setMode('inline')}>
				Close host fullscreen
			</button>
			<InventoryApp />
		</MCPAppContext.Provider>
	);
}
