import { createHmac } from 'node:crypto';

/** Test-only HS256 token, shaped like `mintToken` in packages/server/src/mock-oauth.ts (iss/aud must equal the base URL). */
export function mintTestToken(sub: string, secret: string, baseUrl: string): string {
	const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
	const now = Math.floor(Date.now() / 1000);
	const header = encode({ alg: 'HS256', typ: 'JWT' });
	const payload = encode({
		sub,
		iss: baseUrl,
		aud: baseUrl,
		client_id: 'e2e-apps',
		scope: 'profile vehicles scheduling',
		iat: now,
		exp: now + 6 * 3600,
	});
	const signature = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
	return `${header}.${payload}.${signature}`;
}
