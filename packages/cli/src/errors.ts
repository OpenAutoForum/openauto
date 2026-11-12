/** An expected, user-facing failure: printed as one red line with exit code 1 and no stack trace. */
export class CliError extends Error {
	readonly exitCode: number;

	constructor(message: string, options?: { cause?: unknown; exitCode?: number }) {
		super(message, options?.cause === undefined ? undefined : { cause: options.cause });
		this.name = 'CliError';
		this.exitCode = options?.exitCode ?? 1;
	}
}

export function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/** Ctrl+C / SIGTERM during startup: exit 130 like a shell-interrupted command. */
export function interrupted(): CliError {
	return new CliError('Interrupted.', { exitCode: 130 });
}
