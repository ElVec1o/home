# Sources and licences

| File | What | Source | Terms |
|---|---|---|---|
| `mark.png` | ElVec1o's Game Studios mark (the studio's signature on the boot card and the corner footer) | Studio's own | Studio's own |
| `proxima-emblem.svg`, `proxima-emblem-icon.svg`, `proxima-icon-192.png`, `proxima-icon-512.png` | PROXIMA emblem (the Ark's ring, the red dwarf in its gap, the planet) | Drawn for this game in v0.3; the PNGs are rendered from the SVG with macOS Quick Look | Studio's own |
| `fonts/SourceSerifPro-SemiBold/Bold/Italic.woff2` | Source Serif Pro (titles) | Adobe, SIL OFL 1.1. Copy found on this machine in the Streamlit 1.45.1 package's static media (`research paper/.venv/.../streamlit/static/static/media/`); used unmodified | SIL OFL 1.1 (`fonts/OFL-SourceSerifPro.txt`) |
| `fonts/SourceSansPro-Regular/SemiBold/Bold/Italic.woff2` | Source Sans Pro (text, labels) | same | SIL OFL 1.1 (`fonts/OFL-SourceSansPro.txt`) |
| `fonts/SourceCodePro-Regular/SemiBold.woff2` | Source Code Pro (readings, tooltips) | same | SIL OFL 1.1 (`fonts/OFL-SourceCodePro.txt`) |
| `fonts/Teko-Bold.woff` | Teko Bold (big numerals), Latin subset | Indian Type Foundry; the TTF found in the Unity package cache of the ALGO-9 project (`Asteroids/Visuals/UI/Fonts/Teko-Bold.ttf`), subset locally with fontTools (`pyftsubset`, glyph shapes unchanged, no new name) | SIL OFL 1.1 (`fonts/OFL-Teko.txt`; the licence is also stated in the font's own name table) |

The Source Pro woff2 copies have their name tables stripped by their packager, so the licence could not be read from the files. They are Adobe's Source family, which is published under the SIL OFL 1.1 (Reserved Font Name "Source"); the files are used as they are, under their own name. The OFL text files here carry the licence text and the Adobe copyright line without year (the year range was not verifiable from the files). Nothing was downloaded for the fonts.
The fonts of Sotto (Big Shoulders Stencil, Barlow) that the first version copied have been removed; the old family names survive only as `@font-face` aliases of the new files, so older canvas code is re-fonted.

Pictures other than the photographs and models above are drawn by code.

Further assets (earth/, surf/, people/) are listed with their terms in `LICENSES_STUDIO.md`: NASA imagery (public domain, credit NASA), Poly Haven (CC0), Microsoft Rocketbox (MIT). They were already in the studio's Sotto project; nothing was downloaded for this game.

Derived copies made for v0.2 (same terms as their sources, see `LICENSES_STUDIO.md`): `surf1k/` and `parts/passage/surf512/` are downsized Poly Haven textures (CC0); `portraits/` are renders of Rocketbox avatars (MIT).
