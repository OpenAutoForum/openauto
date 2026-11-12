import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		environment: 'node',
		include: ['src/**/*.test.ts', 'widgets/**/*.test.{ts,tsx}'],
		exclude: ['node_modules/**', 'dist/**', 'tests/browser/**'],
	},
});
