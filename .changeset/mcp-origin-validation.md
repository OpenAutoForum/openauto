---
"@openautoforum/server": patch
---

Reject MCP requests whose `Origin` header is not localhost when `BASE_URL` is a loopback URL, closing the DNS rebinding gap that Host validation alone left open. Public and `--tunnel` deployments are unchanged.
