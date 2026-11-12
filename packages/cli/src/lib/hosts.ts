/** True for localhost, 127.0.0.0/8 and ::1 (with or without URL brackets). */
export function isLoopbackHost(hostname: string): boolean {
	const host = hostname.toLowerCase();
	return host === 'localhost' || host === '::1' || host === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(host);
}

/** True for the IPv4 and IPv6 "all interfaces" bind addresses. */
export function isWildcardHost(hostname: string): boolean {
	return hostname === '0.0.0.0' || hostname === '::' || hostname === '[::]';
}
