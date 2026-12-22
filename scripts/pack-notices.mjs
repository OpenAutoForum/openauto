import { copyFileSync } from 'node:fs';

copyFileSync(new URL('../THIRD_PARTY_NOTICES.md', import.meta.url), 'THIRD_PARTY_NOTICES.md');
