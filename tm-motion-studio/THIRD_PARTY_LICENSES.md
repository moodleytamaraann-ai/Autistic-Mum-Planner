# Third-party licence register — Think Mechanics Motion Studio

Rule: only open, free, commercially usable sources. Anything not yet confirmed from its own licence file is marked **to confirm**. Re-check everything in the pre-release audit.

Last updated: 2026-12-09 (V11).

## In use now (V10)

| Item | How it is used | Licence | Commercial use | Status |
|---|---|---|---|---|
| Tailwind CSS (Play CDN, `cdn.tailwindcss.com`) | Styling, loaded at runtime | MIT | Yes | MIT confirmed from the npm package metadata of tailwindcss 3.4.19 (used locally to compile the CSS for testing). Tailwind's docs say the Play CDN is for development only; the offline build will ship compiled CSS instead. |
| Inter (Google Fonts) | UI font, loaded at runtime | SIL Open Font License 1.1 | Yes | Confirmed from the project page. "Inter" is a trademark of Rasmus Andersson (name only). |
| JetBrains Mono (Google Fonts) | Monospace font, loaded at runtime | SIL OFL 1.1 | Yes | Confirmed from its licence text. |
| Cinzel (Google Fonts) | Display font, loaded at runtime | SIL OFL 1.1 | Yes | Third-party listing (Fontsource); **to confirm** on Google Fonts. |
| Formulas and methods (NOAA solar position, Kasten–Young, Koschmieder, Magnus, Beaufort, Bagnold, Atlas et al., Henyey–Greenstein, Ramer–Douglas–Peucker, Catmull–Rom) | Implemented from the published equations | Not copyrightable as maths; papers are cited in the formula register | Yes | Our own code. |
| All graphics (rain, snow, hail, embers, dust, mist, routes, wet ground, snow and dust build-up, grain) | Drawn procedurally by our own code | Ours | Yes | No third-party art is shipped. |
| Plate-reading methods (Pentland 1982, grey-world + McCamy 1992, MAD noise estimate, He et al. 2009 dark channel) | Implemented from the published methods | Methods, not code; papers cited in the formula register | Yes | Our own code. Check for any method patents in the pre-release audit (none known to me). |

## Removed

| Item | Why it is no longer relevant |
|---|---|
| MediaPipe Tasks Vision (CDN, Google model files) | Removed in V9 together with all AI features. |
| Local GPU Neural Forge (Depth Anything V2, SAM 2 via a local server) | Removed in V9. |

## Approved for V11 (not yet added; check each LICENSE file before adding)

| Item | Licence (as reported) | Notes |
|---|---|---|
| three.js | MIT | Core GPU renderer. |
| three.quarks | MIT | GPU particle system. |
| pmndrs/postprocessing | Zlib | Bloom, depth of field and other film effects. |
| realism-effects (0beqz) | MIT (secondhand) | Motion blur and related effects; confirm the LICENSE file. |
| @takram/three-atmosphere, @takram/three-clouds | MIT, "except where indicated otherwise"; beta | Check per-file notices. |
| WebGL-Fluid-Simulation (Pavel Dobryakov) | MIT | Smoke and dust. |

## Free assets that are safe if we ever ship them

| Source | Licence | Notes |
|---|---|---|
| Poly Haven (HDRIs, textures, models) | CC0 | Confirmed on its licence page. |
| ambientCG (materials, HDRIs) | CC0 1.0 | Confirmed in its docs; redistribution allowed. |
| Kenney (e.g. Particle Pack) | CC0 | Confirmed on the asset page; stylised, not photoreal. |

## Do not ship without written permission

| Source | Reason |
|---|---|
| Shadertoy shaders (including "Heartfelt" rain on glass) | Default licence reported as CC BY-NC-SA 3.0 (non-commercial) unless the author states otherwise. |
| Garg & Nayar rain streak database (Columbia CAVE) | No licence terms found; treat as research-only until the lab confirms. |
| Disney cloud data set | CC BY-SA 3.0 (share-alike); also too heavy for the browser. |
| Pexels, Pixabay, FX Elements, Envato, Adobe Stock, Storyblocks overlays | Not CC0; Pexels and Pixabay prohibit standalone redistribution. Users may load their own licensed plates instead. |

## V12 additions
No new libraries, data files or assets. New methods are published formulas implemented from scratch: Wyman, Sloan & Shirley (2013) multi-lobe CIE fit (published method, coefficients re-typed from the paper, not a shipped data file); NOAA solar-position algorithm (US government work); Snell/Cauchy optics; Planck's law (physical constants, CODATA). Split-step Fourier is a textbook method; the FFT is our own code.
