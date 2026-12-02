import { defineLiveConfig } from 'sunpeak/test/live/config';

// Sunpeak reads this package's name to select the developer-mode plugin in ChatGPT.
process.env.SUNPEAK_PROJECT_ROOT = import.meta.dirname;

export default defineLiveConfig({
	authDir: '.auth',
	server: { url: process.env.OPENAUTO_LIVE_MCP_URL ?? 'http://127.0.0.1:3392/mcp' },
});
