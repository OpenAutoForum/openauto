---
"@openautoforum/server": patch
---

Upgrade the widget UI libraries and the logger: `react-intl` 12, `lucide-react` 1.x, `@hookform/resolvers` 7 and `pino` 10 (a runtime dependency).

- `lucide-react` 1.x redraws two icons in the inventory gallery widget: the "List" view toggle and the "More filters" (`SlidersHorizontal`) icon. No other widget rendering changes.
- `pino` 10 requires Node.js >= 20; this package already requires Node.js >= 24.
