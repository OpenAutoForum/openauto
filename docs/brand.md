<a href="../README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="../.github/assets/brand/logo-white.svg"><img src="../.github/assets/brand/logo-black.svg" alt="Open Auto" width="160"></picture></a>

# Brand

How to use the Open Auto name, logo, colors and type in this repository and in material about the project. The source is the project site, [openautoforum.org](https://www.openautoforum.org/). All files are in [`.github/assets/brand`](../.github/assets/brand).

## Logo

| File | Use |
|---|---|
| `logo-white.svg` | One-line wordmark on dark backgrounds |
| `logo-black.svg` | One-line wordmark on light backgrounds |
| `logo-stacked-white.svg` | Two-line wordmark on dark backgrounds, for square spaces |
| `logo-stacked-black.svg` | Two-line wordmark on light backgrounds, for square spaces |
| `icon.png` | "OA" icon (180×180), for avatars and favicons |

- Use the wordmark in black or white only. Do not recolor, stretch, outline or add effects.
- Keep clear space around it of at least the height of its letters.
- In markdown that GitHub renders, use a `<picture>` element so the logo follows the reader's theme (see the top of this file).

## Colors

| Name | Hex | Use |
|---|---|---|
| Auto black | `#000000` | Main background |
| Open yellow | `#FFCC00` | Headlines, highlights, primary actions |
| Dark grey | `#303030` | Body text on light backgrounds |
| Dark yellow | `#FFD653` | Yellow tints |
| Mid yellow | `#FFE081` | Yellow tints |
| Light yellow | `#FFF4D5` | Light yellow backgrounds |
| Mid grey | `#5E5E5E` | Secondary text |
| Grey | `#919191` | Muted text, borders |
| Light grey | `#C6C6C6` | Secondary text on black |
| Off-white | `#E8E8E8` | Light backgrounds, dividers |

Yellow text on white fails contrast; use yellow on black, or black on yellow.

## Typography

- Titles: [Bungee Hairline](https://fonts.google.com/specimen/Bungee+Hairline), uppercase, wide letter-spacing.
- Body: [Lato](https://fonts.google.com/specimen/Lato).

Both are free under the SIL Open Font License. GitHub markdown cannot load web fonts, so text set in Bungee Hairline ships as an image.

## Banner and social preview

`banner.png` (top of the README) and `social-preview.png` (the card shown when the repository link is shared) are rendered from the HTML templates in `.github/assets/brand/src`. After changing a template or the tagline, regenerate both with:

```bash
pnpm brand:render
```

It needs network access to Google Fonts and fails if the fonts do not load. The social preview is not picked up automatically: upload `social-preview.png` in the repository's Settings → General → Social preview.

## Brand packs and widgets

The Open Auto brand identifies the project, not the experiences built with it. Widgets and everything a pack renders use the pack's own brand (`theme.primaryColor`, `theme.accentColor`, `theme.logoUrl`), never Open Auto's. See [create-a-pack.md](create-a-pack.md).

## Trademark

Open Auto and the Open Auto logo are trademarks of their respective owner and are not licensed under Apache 2.0.
