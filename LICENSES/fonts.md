# Bundled board fonts: licenses and sources

All fonts below are free fonts licensed under the SIL Open Font License 1.1 (OFL-1.1).
They are published on npm as Fontsource packages (`@fontsource/<name>`). Only the
Arabic and Latin subsets were copied, as woff2 files, into `public/fonts/<name>/`,
with each font's OFL text saved next to its files as `LICENSE.txt`.

The @font-face rules are generated into `src/board/boardFonts.css`, with family names
prefixed `SB ` so they do not clash with fonts loaded elsewhere on the page.

| Folder | Fontsource version | License |
|---|---|---|
| aref-ruqaa | 6.0.0 | OFL-1.1 |
| cairo | 6.0.0 | OFL-1.1 |
| caveat | 6.0.2 | OFL-1.1 |
| el-messiri | 6.0.0 | OFL-1.1 |
| gochi-hand | 6.0.0 | OFL-1.1 |
| inter | 6.0.2 | OFL-1.1 |
| kalam | 6.0.0 | OFL-1.1 |
| katibeh | 6.0.1 | OFL-1.1 |
| lalezar | 6.0.2 | OFL-1.1 |
| patrick-hand | 6.0.2 | OFL-1.1 |
| playpen-sans-arabic | 6.0.0 | OFL-1.1 |
| readex-pro | 6.0.2 | OFL-1.1 |
| reem-kufi | 6.0.2 | OFL-1.1 |
| shadows-into-light | 6.0.0 | OFL-1.1 |
| tajawal | 6.0.0 | OFL-1.1 |
| ibm-plex-sans-arabic | from IBM/plex (packages/plex-sans-arabic) | OFL-1.1 |
| space-grotesk | from floriankarsten/space-grotesk | OFL-1.1 |

Total woff2 size added: about 0.86 MB (35 files).

IBM Plex Sans Arabic (the default UI face) and Space Grotesk are also bundled in
`public/fonts/ibm-plex-sans-arabic/` and `public/fonts/space-grotesk/`. Their OFL 1.1
texts are saved as `LICENSE.txt` in each folder, copied from the official repositories.
