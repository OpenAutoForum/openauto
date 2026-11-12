import { createServer } from 'node:net';
import { CliError } from '../errors.js';

export function portInUseError(port: number): CliError {
	return new CliError(`Port ${port} is already in use. Stop the other process or pass --port <number>.`);
}

/** Fails fast (before any tunnel opens) when something already listens on `host:port`. */
export async function assertPortFree(port: number, host: string): Promise<void> {
	const error = await new Promise<NodeJS.ErrnoException | undefined>((resolve) => {
		const server = createServer();
		server.once('error', (err: NodeJS.ErrnoException) => resolve(err));
		server.listen({ port, host, exclusive: true }, () => server.close(() => resolve(undefined)));
	});
	if (!error) return;
	if (error.code === 'EADDRINUSE') throw portInUseError(port);
	if (error.code === 'EACCES') throw new CliError(`Port ${port} needs elevated permissions; pass --port <number>.`);
	throw new CliError(`Port ${port} is not available (${error.code ?? error.message}).`);
}
