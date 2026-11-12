import { CliError } from './errors.js';

export const MIN_NODE_VERSION = '22.13.0';

function parts(version: string): number[] {
	return version
		.replace(/^v/, '')
		.split('.')
		.map((part) => Number.parseInt(part, 10) || 0);
}

export function assertNodeVersion(current: string = process.versions.node, min: string = MIN_NODE_VERSION): void {
	const [a, b] = [parts(current), parts(min)];
	for (let i = 0; i < 3; i++) {
		if ((a[i] ?? 0) > (b[i] ?? 0)) return;
		if ((a[i] ?? 0) < (b[i] ?? 0)) {
			throw new CliError(`Open Auto needs Node >= ${min} (found ${current.replace(/^v/, '')})`);
		}
	}
}
