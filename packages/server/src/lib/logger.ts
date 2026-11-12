/**
 * Structured Logger — pino-based logging for open-auto-mcp.
 *
 * Control verbosity via LOG_LEVEL environment variable:
 *   debug, info, warn, error, silent
 *
 * In development, pair with pino-pretty for human-readable output:
 *   LOG_LEVEL=debug pnpm dev | pnpm pino-pretty
 */

import type { Logger as PinoLogger } from 'pino';
import { pino } from 'pino';
import { z } from 'zod';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

function getLogLevel(): LogLevel {
	return z
		.enum(['debug', 'info', 'warn', 'error', 'silent'])
		.catch('info')
		.parse(process.env.LOG_LEVEL?.toLowerCase() ?? 'info');
}

// pino-pretty is in `dependencies` (not devDependencies): this package uses plain tsc, not a
// bundler, so pino-pretty must exist in node_modules at runtime when NODE_ENV !== 'production'.
// Bundled packages can list it as devDependency; an unbundled package using tsc cannot.
const rootLogger = pino({
	level: getLogLevel(),
	transport: process.env.NODE_ENV !== 'production' ? { target: 'pino-pretty', options: { colorize: true } } : undefined,
});

export type Logger = PinoLogger;

export function createLogger(context: string): Logger {
	return rootLogger.child({ context });
}
