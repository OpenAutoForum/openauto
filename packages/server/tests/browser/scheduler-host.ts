import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge';
import type { CallToolRequest, CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { bootstrap, type SchedulerWidget } from './scheduler-fixtures.js';

const params = new URLSearchParams(location.search);
const widget = params.get('widget') as SchedulerWidget;
const state = params.get('state') ?? 'ready';
const calls: CallToolRequest['params'][] = [];
const messages: unknown[] = [];
const links: string[] = [];
const modelContexts: unknown[] = [];
const frame = document.getElementById('widget') as HTMLIFrameElement;
const bridge = new AppBridge(
	null,
	{ name: 'scheduler-browser-host', version: '1.0.0' },
	{
		serverTools: {},
		openLinks: {},
		logging: {},
		message: {},
		updateModelContext: {},
	},
	{
		hostContext: {
			theme: params.get('theme') === 'dark' ? 'dark' : 'light',
			displayMode: 'inline',
			...(params.has('locale') ? { locale: params.get('locale') ?? undefined } : {}),
		},
	},
);
bridge.oncalltool = async (call) => {
	calls.push(call);
	// Playwright owns this endpoint with page.route; no separate mock server/process.
	const response = await fetch('/__scheduler_tool', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(call),
	});
	if (!response.ok) throw new Error(`Test endpoint returned ${response.status}`);
	return (await response.json()) as CallToolResult;
};
bridge.onmessage = async (message) => {
	messages.push(message);
	return {};
};
bridge.onupdatemodelcontext = async (context) => {
	modelContexts.push(context);
	return {};
};
bridge.onopenlink = async ({ url }) => {
	links.push(url);
	return {};
};
bridge.oninitialized = async () => {
	const conversationLocale = params.get('conversationLocale');
	await bridge.sendToolInput({
		arguments: conversationLocale && !params.has('resultLocaleOnly') ? { conversationLocale } : {},
	});
	if (state !== 'loading') {
		const result = bootstrap(widget, state);
		if (widget === 'booking-wizard' && params.has('selectedVehicleVin')) {
			const vehicles = result._meta?.vehicles;
			if (Array.isArray(vehicles) && vehicles.length) {
				vehicles.push({
					...vehicles[0],
					vin: 'DEMO00000000000002',
					model: 'Lumora One',
				});
			}
		}
		await bridge.sendToolResult({
			content: [],
			...result,
			structuredContent: {
				...result.structuredContent,
				...(conversationLocale ? { conversationLocale } : {}),
			},
			_meta: {
				...result._meta,
				...(params.has('selectedVehicleVin') ? { selectedVehicleVin: params.get('selectedVehicleVin') } : {}),
			},
		});
	}
	document.body.dataset.connected = 'true';
};
Object.assign(window, {
	schedulerHost: {
		calls,
		messages,
		links,
		modelContexts,
		setLocale: (locale: string) => bridge.setHostContext({ locale }),
		setResult: (nextState: string) => bridge.sendToolResult({ content: [], ...bootstrap(widget, nextState) }),
	},
});
const target = frame.contentWindow;
if (!target) throw new Error('Missing scheduler iframe window');
await bridge.connect(new PostMessageTransport(target, target));
frame.src = `/scheduler-widget.html?${params}`;
