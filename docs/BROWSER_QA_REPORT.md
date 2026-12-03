# Browser QA Report — CU-MK-004 V002

## Test Environment
- **Browser:** Google Chrome (headless via Playwright Python)
- **Server:** Local HTTP server with HTTP `Range` (`206 Partial Content`) support mounted at subpath `/cariumrah-webinar-demo/`
- **Test Suite:** `tests/browser/qa_suite.py`
- **Summary:** **25 passed, 0 failed** (Firefox/WebKit and Lighthouse CLI not run in this environment).

## Tested Viewports (Zero Horizontal Overflow)
- **Desktop:** `1920×1080`, `1440×900`, `1366×768`
- **Tablet:** `1024×768`, `768×1024`
- **Mobile:** `430×932`, `390×844`, `375×812`, `320×568`

## Scroll-Scrubbing Measurements (`currentTime` in seconds, 10.0s video)
| Scroll Position | Forward Scrub | Reverse Scrub |
|---|---|---|
| 0% | `0.000s` | `0.016s` |
| 25% | `2.491s` | `2.516s` |
| 50% | `4.984s` | `5.009s` |
| 75% | `7.484s` | `7.516s` |
| 100% | `9.962s` | — |

## Test Group Results
- **Group A (Initial Load):** Logo, static poster, H1, and CTA render immediately; 0 console errors; 0 failed requests.
- **Group B (Cinematic Scroll):** Video metadata (`1920×1080`, `10.0s`) loads paused and muted; monotonic forward and reverse scrubbing verified.
- **Group C (Navigation):** Header anchor links and mobile drawer open/Escape-close verified.
- **Group D (Registration Regression):** `Isi data contoh` populates synthetic data; submit renders safe `textContent` summary; 0 network requests; 0 `localStorage`/`sessionStorage`/cookie writes; reset restores form.
- **Group E (Responsive):** Zero horizontal overflow across all 9 desktop, tablet, and mobile viewports.
- **Group F (Fallback & Accessibility):** `prefers-reduced-motion: reduce`, `.mp4` network abort fallback, and JS-disabled rendering all verified.
- **Group G (Deployment Path):** All relative assets resolve under `/cariumrah-webinar-demo/`.
- **Performance Network Check:** Desktop loads only `hero-desktop.mp4` (`7.19 MB`); mobile (`390×844`) loads only `hero-mobile.mp4` (`3.59 MB`).

## Screenshot Evidence (Local `qa-evidence/`, gitignored)
- `01_desktop_hero_00.png` through `09_desktop_fullpage.png`
- `10_mobile_hero_00.png` through `14_mobile_fullpage.png`
- `15_reduced_motion.png`, `16_video_failure_fallback.png`
