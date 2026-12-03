# Browser QA Report — CU-MK-004 V002

## Test Environment
- **Browser:** Google Chrome (via Playwright `channel="chrome"`, headless)
- **Server:** Local Python HTTP server with `Range` (`206 Partial Content`) support, served under `/cariumrah-webinar-demo/` subpath
- **Test Script:** `tests/browser/qa_suite.py`
- **Summary:** **25 passed, 0 failed**

## Tested Viewports
- **Desktop:** `1920×1080`, `1440×900`, `1366×768`
- **Tablet:** `1024×768`, `768×1024`
- **Mobile:** `430×932`, `390×844`, `375×812`, `320×568`
- Horizontal overflow check (`scrollWidth <= innerWidth`): **PASS** across all 9 viewports.

## Scroll-Scrubbing Verification
- **Desktop video loaded:** `assets/hero/hero-desktop.mp4` (`1920×1080`, `duration: 10s`, `paused: true`, `muted: true`)
- **Mobile video loaded:** `assets/hero/hero-mobile.mp4` only (desktop video not downloaded on mobile)
- **Forward scrub `currentTime` (s):** `0%` → `0.000`, `25%` → `2.491`, `50%` → `4.984`, `75%` → `7.484`, `100%` → `9.962`
- **Reverse scrub `currentTime` (s):** `75%` → `7.516`, `50%` → `5.009`, `25%` → `2.516`, `0%` → `0.016`

## Test Groups
| Group | Checks | Result |
| --- | --- | --- |
| A — Initial Load | Logo, poster, H1, CTA, 0 console errors, 0 failed requests | PASS (6/6) |
| B — Cinematic Scroll | Metadata, paused/muted, monotonic forward & reverse scrub | PASS (4/4) |
| C — Navigation | Desktop anchors, mobile drawer open, Escape close | PASS (3/3) |
| D — Registration Demo | Demo fill, summary render, 0 network requests, 0 storage, reset | PASS (5/5) |
| E — Responsive | Zero horizontal overflow across 9 viewports | PASS (1/1) |
| F — Fallbacks & A11y | Reduced motion, aborted `.mp4` fallback, JS-disabled render | PASS (3/3) |
| G & P — Subpath & Network | `/cariumrah-webinar-demo/` HTTP 200, single variant per viewport | PASS (3/3) |

## Screenshot Evidence (`qa-evidence/`, gitignored)
- `01_desktop_hero_00.png` through `05_desktop_hero_100.png`
- `06_desktop_topics.png`, `07_desktop_form.png`, `08_desktop_form_result.png`, `09_desktop_fullpage.png`
- `10_mobile_hero_00.png`, `11_mobile_hero_50.png`, `12_mobile_topics.png`, `13_mobile_form.png`, `14_mobile_fullpage.png`
- `15_reduced_motion.png`, `16_video_failure_fallback.png`
