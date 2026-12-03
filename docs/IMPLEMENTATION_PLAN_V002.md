# CU-MK-004 V002 — Implementation Plan

**Asset ID:** CU-MK-004  
**Version:** V002 — Cinematic Scroll Experience  
**Creative Concept:** The Gateway to a New Chapter  
**Baseline Commit:** `6fa33cc901cdd890a46fb8cb6ca5d139b431819d` (`main`)  
**Implementation Branch:** `feat/cinematic-scroll-hero`

---

## 1. Repository & Asset Audit Summary

- **Existing `index.html`:** Standalone 330 KB HTML file containing inline CSS, inline JS (`#form`, `#fill`, `#result`, `#summary`, `#next`, `#reset`), and two base64-embedded assets:
  - Cari Umrah cream ribbon symbol (`200x154` PNG, ~16 KB) -> extracted to `assets/brand/logo-cream.webp` (`8.7 KB`).
  - Webinar concept poster (`800x1000` JPEG, ~221 KB) -> extracted to `assets/campaign/webinar-poster.webp` (`163 KB`).
- **Supplied Hero Assets:**
  - `CU-WEB-HERO-001_scroll_1080p.mp4`: `7,188,488` bytes (`7.19 MB`), H.264 (`avc1`), `10.000s` duration, `240` frames (`24 FPS`), `0` audio tracks, `20` keyframes (every 12 frames / `0.5s`), `moov` atom at offset 32 (`faststart`).
  - `CU-WEB-HERO-001_poster.webp`: `1920x1080` WebP (`192,516` bytes / `192.5 KB`).
- **Environment:** Windows, Python 3.13, Playwright + Google Chrome (`158.0.8127.89`), Node.js.

## 2. Architecture

Static multi-file architecture compatible with GitHub Pages subpath (`/cariumrah-webinar-demo/`) using relative URLs:

```text
cariumrah-webinar-demo/
├── index.html
├── .nojekyll
├── README.md
├── assets/
│   ├── brand/logo-cream.webp
│   ├── campaign/webinar-poster.webp
│   └── hero/
│       ├── hero-desktop.mp4
│       ├── hero-mobile.mp4
│       ├── first-frame.webp
│       └── last-frame.webp
├── css/
│   ├── base.css
│   ├── cinematic-hero.css
│   ├── sections.css
│   └── responsive.css
├── js/
│   ├── app.js
│   ├── cinematic-scroll.js
│   ├── reveal.js
│   └── registration-demo.js
├── tests/browser/
│   └── qa_suite.py
└── docs/
    ├── IMPLEMENTATION_PLAN_V002.md
    ├── VIDEO_OPTIMIZATION_REPORT.md
    ├── BROWSER_QA_REPORT.md
    └── RELEASE_V002.md
```

## 3. Execution Phases

1. **Video & Frame Assets:** Copy/validate `hero-desktop.mp4`, generate `hero-mobile.mp4` (`1280x720`, 24 FPS, 0.5s keyframes, no audio, faststart) if FFmpeg is available, and extract `last-frame.webp`.
2. **Cinematic Hero & Scroll Engine:** 300vh desktop sticky track (`100svh`), 7-layer stack, left-aligned editorial typography preserving the Green Dome on the right, 4 narrative chapters (`0-22%`, `22-47%`, `47-72%`, `72-100%`), passive scroll + `requestAnimationFrame` lerp + seek coalescing + `IntersectionObserver` + `prefers-reduced-motion` static fallback.
3. **Full Landing Page Redesign:** Cohesive Deep Green (`#073D36`), Dark Forest (`#102D28`), Champagne Gold (`#D2AD6A`), Warm Ivory (`#FAF9F6`), Cream (`#EAD9B5`) design system across Intro, 4 Topics, 4-Step Customer Journey timeline, Webinar Concept (with extracted poster), Registration Simulation (preserving all fields, validation, demo fill, safe `textContent` summary, and reset), FAQ accordion, and Footer.
4. **QA & Performance:** Playwright automated browser suite across desktop/tablet/mobile viewports, subpath `/cariumrah-webinar-demo/` verification, fallback tests, and screenshot evidence capture.
5. **Release:** Clean commit on `feat/cinematic-scroll-hero`, push/PR/merge to `main` (subject to remote auth), and GitHub Pages verification.
