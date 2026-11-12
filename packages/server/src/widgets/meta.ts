import type { WidgetSlotId } from './slots.js';

export interface AppResourceCSP {
	connectDomains?: string[];
	resourceDomains?: string[];
	frameDomains?: string[];
	baseUriDomains?: string[];
}

export interface AppResourceMeta {
	csp?: AppResourceCSP;
	prefersBorder?: boolean;
	domain?: string;
	[key: string]: unknown;
}

export interface BuildWidgetResourceMetaOptions {
	assetBaseUrl?: string;
	prefersBorder?: boolean;
	/** Shown to the model so it doesn't redundantly narrate the widget's content. */
	widgetDescription?: string;
	/** Extra origins to allow in CSP resourceDomains (e.g. image CDNs). */
	extraResourceDomains?: string[];
}

export interface WidgetResourceMetaResult {
	ui: AppResourceMeta;
	openai: Record<string, unknown>;
}

export function buildWidgetResourceMeta(options: BuildWidgetResourceMetaOptions): WidgetResourceMetaResult {
	const { assetBaseUrl, prefersBorder = true, widgetDescription, extraResourceDomains = [] } = options;

	let assetOrigin: string | undefined;
	if (assetBaseUrl) {
		try {
			assetOrigin = new URL(assetBaseUrl).origin;
		} catch {
			throw new Error(`Invalid assetBaseUrl "${assetBaseUrl}": must be a fully-qualified URL`);
		}
	}

	const baseResourceDomains = assetOrigin ? [assetOrigin] : [];
	const allResourceDomains = [...baseResourceDomains, ...extraResourceDomains];

	const ui: AppResourceMeta = {
		csp: {
			connectDomains: assetOrigin ? [assetOrigin] : [],
			resourceDomains: allResourceDomains,
			frameDomains: ['https://*.oaiusercontent.com'],
		},
		prefersBorder,
		...(assetOrigin && { domain: assetOrigin }),
	};

	const openai: Record<string, unknown> = {
		'openai/widgetPrefersBorder': prefersBorder,
		'openai/widgetDomain': assetOrigin ?? 'https://chatgpt.com',
		'openai/widgetCSP': assetOrigin
			? {
					connect_domains: [assetOrigin],
					resource_domains: allResourceDomains,
					frame_domains: ['https://*.oaiusercontent.com'],
				}
			: {
					connect_domains: ['https://chatgpt.com'],
					resource_domains: ['https://*.oaistatic.com'],
					frame_domains: ['https://*.oaiusercontent.com'],
				},
		...(widgetDescription && { 'openai/widgetDescription': widgetDescription }),
	};

	return { ui, openai };
}

export interface AppToolMeta {
	resourceUri: string;
}

/** Accepts string so hello widget can register before any slot IDs exist. */
export function getTemplateUri(widgetName: string): string {
	return `ui://widget/${widgetName}.html`;
}

export function buildToolWidgetMeta(slotId: WidgetSlotId): {
	ui: AppToolMeta;
} {
	return {
		ui: { resourceUri: getTemplateUri(slotId) },
	};
}
