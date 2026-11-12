import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: '.',
	use: { baseURL: 'http://127.0.0.1:5186', screenshot: 'only-on-failure' },
	webServer: {
		cwd: resolve(import.meta.dirname, '../..'),
		command:
			'pnpm build:widgets && pnpm exec vite tests/browser --config vite.config.ts --host 127.0.0.1 --port 5186 --strictPort',
		url: 'http://127.0.0.1:5186',
	},
	projects: [
		{ name: 'chromium', use: { ...devices['Desktop Chrome'] } },
		{ name: 'webkit', use: { ...devices['Desktop Safari'] } },
	],
});
