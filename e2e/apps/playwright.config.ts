import { resolve } from 'node:path';
import type { PlaywrightTestConfig } from '@playwright/test';
import { defineConfig } from 'sunpeak/test/config';
import { mintTestToken } from './mint-token.js';

// Fixed, clearly test-only values: the server binds loopback only and the secret protects nothing.
const PORT = 3391;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const JWT_SECRET = 'e2e-only-not-a-secret';
const CUSTOMER_ID = 'cust-km-001';

const config = defineConfig({
	testDir: 'tests',
	server: {
		url: `${BASE_URL}/mcp`,
		headers: { Authorization: `Bearer ${mintTestToken(CUSTOMER_ID, JWT_SECRET, BASE_URL)}` },
	},
	visual: { maxDiffPixelRatio: 0.01 },
});

// sunpeak does not start an HTTP server for `server.url`, so we add our own Playwright webServer. It must come
// first: sunpeak's inspector server probes the MCP URL as soon as it starts.
const e2eConfig: PlaywrightTestConfig = {
	...config,
	webServer: [
		{
			command: `node ${resolve(import.meta.dirname, '../../packages/cli/dist/bin.js')} start --port ${PORT}`,
			url: `${BASE_URL}/health`,
			env: { JWT_SECRET, PATH: process.env.PATH ?? '' },
			reuseExistingServer: false,
			timeout: 60_000,
		},
		...(Array.isArray(config.webServer) ? config.webServer : config.webServer ? [config.webServer] : []),
	],
};

export default e2eConfig;
