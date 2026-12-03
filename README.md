# Cari Umrah × Umrah Provider — CU-MK-004 V002

**Cinematic Scroll Experience** (*The Gateway to a New Chapter*) — an internal interactive webinar prototype for Cari Umrah × Umrah Provider.

> **Prototype Notice:** This is an internal concept prototype. The webinar is not yet officially confirmed. It does not accept real registrations, process payments, store data in a database, or transmit personal information.

## Local Startup

Run any static HTTP server from the repository root:

```powershell
python -m http.server 8080
```

Then open `http://localhost:8080/` in your browser.

## Project Structure

```text
cariumrah-webinar-demo/
├── index.html
├── .nojekyll
├── README.md
├── assets/
│   ├── brand/logo-cream.webp
│   ├── campaign/webinar-poster.webp
│   └── hero/
│       ├── hero-desktop.mp4       (1920×1080, 24 fps, 10s, no audio, 7.19 MB)
│       ├── hero-mobile.mp4        (1280×720, 24 fps, 10s, no audio, 3.59 MB)
│       ├── first-frame.webp       (1920×1080, 192.5 KB)
│       └── last-frame.webp        (1920×1080, 271.4 KB)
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

## Privacy & Prototype Constraints

- `<meta name="robots" content="noindex, nofollow">`
- Zero external analytics, tracking pixels, or third-party font CDNs.
- Registration simulation runs 100% client-side in memory; no `localStorage`, `sessionStorage`, cookies, or network submissions.
- Respects `prefers-reduced-motion: reduce` and `navigator.connection.saveData`.

## Automated Browser QA

```powershell
python tests/browser/qa_suite.py
```

## Deployment

Static site hosted on GitHub Pages from the `main` branch (`https://naufalnab.github.io/cariumrah-webinar-demo/`).
