# Voice Gram Sabha: hi-fi UI v1.0

Static HTML/CSS mockups that become the real app's markup. Source of truth: `../docs/03`, `04` and `05`. Brand: `../logo/final`.

## Files
- `tokens.css`: design tokens (colour, type scale, spacing, radius, elevation, touch targets, motion)
- `components.css`: components. Villager PWA classes start with `.v-`, console classes with `.d-`
- `screens/*.html`: 19 built pages (01–11 villager mobile, 12–17 console, 18 landing, 19 design-system reference)
- `shots/*.png`: screenshots at 2x (390×844 mobile, 1440×900 desktop; 18 and 19 are full-page)
- `boards/mobile-board.png` and `boards/desktop-board.png`: overview boards
- `src/pages/*.html`: templates. `src/build.py` inlines the Lucide icons and the custom handpump, streetlight and drain icons into `screens/`
- `src/shoot.py`: screenshots. `src/make_boards.py`: builds the boards

## Rebuild
    python3 src/build.py && python3 src/shoot.py && python3 src/make_boards.py

The scripts need Playwright and `/usr/bin/google-chrome`. Fonts are bundled in `assets/fonts`: Poppins, Inter, Noto Sans Telugu and Noto Sans Devanagari.
Icons are Lucide (ISC licence), stored in `assets/lucide`.

Sample data (Kondapur GP, Siddipet, Telangana) is illustrative. The Telugu copy follows doc 05 §5, and a native speaker still needs to review it.
