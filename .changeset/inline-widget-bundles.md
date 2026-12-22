---
"@openautoforum/server": patch
"@openautoforum/cli": patch
---

Widgets load reliably through `openauto start --tunnel`: each widget is built as one self-contained bundle and inlined into its `ui://widget/*.html` resource, so the host fetches nothing from the server to render it, and responses are gzip-compressed. Through a Cloudflare Quick Tunnel the cold load of the old asset waterfall took 2–17 s and could time the widget out in ChatGPT; the inlined widget renders about 0.1 s after the resource arrives. `openauto smoke` accepts an inlined widget bundle.
