# Voice Gram Sabha — official logo (Circle Voice)

Josh chose option B, Circle Voice, as the official mark.

## Which file to use

- App icon, avatars, and any size **40 px and above**: `svg/icon.svg` (or `png/icon-1024.png`, `icon-512.png`, `icon-192.png`, `icon-64.png`).
- **32 px, 24 px, 16 px, and favicons**: `svg/icon-small.svg` or `svg/favicon.svg`, plus `png/icon-32.png`, `png/icon-16.png`, and `favicon.ico`.
- iOS home screen: `png/apple-touch-180.png` (square; iOS applies its own mask).
- Wordmark next to the icon: `svg/lockup-horizontal.svg` (light) or `lockup-horizontal-dark.svg` (cream type for dark grounds). Stacked versions sit in the same folder.
- One-colour print or a single-colour footer: `svg/icon-black.svg`, `svg/icon-white.svg`, or the knockout marks `svg/mark-black.svg` and `svg/mark-white.svg`.

## Colour

| Name | Hex | Role |
|---|---|---|
| Terracotta | `#B8431F` | Tile, centre figure |
| Clay | `#C56A40` | Side figures (3:1 contrast on cream) |
| Cream | `#FFF4E0` | Bubble, wordmark on dark |
| Ink | `#1C2420` | Wordmark on light, mono black |

Wordmark is Poppins SemiBold, shaped with HarfBuzz and outlined to paths in every SVG.

## Rules in brief

Clear space is **x = 1/8 of the icon’s height** on every side. Don’t stretch, rotate, recolour, outline, or crop the mark. Don’t use the full three-figure mark below 40 px.

See `brand-sheet.png` for the full guidance: lockups, sizes, monochrome, clear space, minimum sizes, and do/don’t.

Regenerate this kit: `python3 src/finalize.py` (from `/workspace/hackathon/logo`).
