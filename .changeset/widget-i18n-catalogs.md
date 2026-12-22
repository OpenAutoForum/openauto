---
"@openautoforum/server": patch
---

Product comparison copy now comes from the shared widget catalogs (with ICU plurals), the loading indicators' accessible name is localized, and a stray es-MX-only message was removed. New tests keep the en-US, es-MX and pt-BR catalogs in lockstep and fail on hardcoded user-facing strings in widget components.
