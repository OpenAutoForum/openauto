import { createServer, type Server, type Socket } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { publicHealthProbe } from './probe.js';

// Accepts TCP connections and never answers, so the TLS handshake hangs.
let server: Server;
let url: string;
const sockets: Socket[] = [];

beforeAll(async () => {
	server = createServer((socket) => sockets.push(socket));
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	url = `https://127.0.0.1:${(server.address() as { port: number }).port}/health`;
});
afterAll(async () => {
	for (const socket of sockets) socket.destroy();
	await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('publicHealthProbe', () => {
	it('rejects once the overall timeout passes', async () => {
		const started = Date.now();
		await expect(publicHealthProbe(url, 200)).rejects.toThrow();
		expect(Date.now() - started).toBeLessThan(2000);
	});

	it('rejects as soon as the caller aborts', async () => {
		const controller = new AbortController();
		const started = Date.now();
		const probe = publicHealthProbe(url, 10_000, controller.signal);
		setTimeout(() => controller.abort(), 50);
		await expect(probe).rejects.toThrow();
		expect(Date.now() - started).toBeLessThan(2000);
	});
});
