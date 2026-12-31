"""Header lockup at many widths, menu keyboard focus, plain hero and video byte ranges (local staging)."""
import json
import os
import subprocess
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / os.environ.get("EVIDENCE_DIR", "artifacts/cu-mk-004/v003/continuation")
(OUT / "screenshots").mkdir(parents=True, exist_ok=True)
WEB = "http://127.0.0.1:4213"
report = {"header": [], "checks": {}}

MEASURE = """() => {
  const group = document.querySelector('.brand-group').getBoundingClientRect();
  const next = [...document.querySelectorAll('.nav-links, .nav-toggle')]
    .find((node) => getComputedStyle(node).display !== 'none').getBoundingClientRect();
  const logo = document.querySelector('.partner-lockup img');
  const box = logo.getBoundingClientRect();
  // Measure the logo itself: a squeezed flex parent can be narrower than what it draws.
  return { overflow: document.documentElement.scrollWidth - innerWidth,
    gap: Math.round(next.left - Math.max(group.right, box.right)),
    logo: [Math.round(box.width), Math.round(box.height)], loaded: logo.naturalWidth > 0 };
}"""

server = subprocess.Popen(["node", "scripts/staging-server.js"], cwd=ROOT, stdout=subprocess.PIPE, text=True,
                          env={**os.environ, "WEB_PORT": "4213", "API_PORT": "4214"})
try:
    server.stdout.readline()
    time.sleep(0.2)
    with sync_playwright() as playwright:
        engines = {"chromium": playwright.chromium.launch(),
                   "webkit": playwright.webkit.launch(executable_path=os.environ.get("WEBKIT_PATH") or None)}
        for name, browser in engines.items():
            for width, height in [(320, 640), (360, 800), (390, 844), (768, 1024), (900, 800), (1280, 800), (1440, 900)]:
                context = browser.new_context(viewport={"width": width, "height": height})
                page = context.new_page()
                page.goto(WEB, wait_until="load")
                page.wait_for_timeout(700)
                result = page.evaluate(MEASURE)
                result["ok"] = (result["overflow"] <= 0 and result["gap"] >= 4 and result["loaded"]
                                and result["logo"][0] == result["logo"][1])
                report["header"].append({"browser": name, "width": width, **result})
                if (name, width) in (("chromium", 1440), ("chromium", 360), ("webkit", 390)):
                    page.screenshot(path=str(OUT / f"screenshots/header-{name}-{width}.jpg"), quality=78)
                context.close()

        for width, height in [(360, 800), (390, 844)]:
            context = engines["webkit"].new_context(viewport={"width": width, "height": height}, reduced_motion="reduce")
            page = context.new_page()
            page.goto(WEB, wait_until="load")
            page.wait_for_timeout(700)
            report["checks"][f"reducedMotionHeroClearsHeader{width}"] = page.evaluate(
                "document.querySelector('.chapter.is-active .chapter-eyebrow').getBoundingClientRect().top"
                " >= document.querySelector('#site-header').getBoundingClientRect().bottom")
            context.close()
        context = engines["chromium"].new_context(viewport={"width": 390, "height": 844})
        page = context.new_page()
        page.goto(WEB, wait_until="load")
        page.click("#nav-toggle")
        inside = []
        for _ in range(9):
            page.keyboard.press("Tab")
            inside.append(page.evaluate("document.querySelector('#mobile-menu').contains(document.activeElement)"))
        page.keyboard.press("Escape")
        report["checks"]["menuFocusStaysInside"] = all(inside)
        report["checks"]["escapeReturnsFocus"] = page.evaluate("document.activeElement.id") == "nav-toggle"
        videos = []
        page.on("request", lambda request: videos.append(request.url) if request.url.endswith(".mp4") else None)
        page.goto(WEB + "/?hero=plain", wait_until="load")
        page.wait_for_timeout(700)
        report["checks"]["plainHeroLoadsNoArtwork"] = not videos and page.locator(".cinematic-media img").count() == 0
        page.screenshot(path=str(OUT / "screenshots/hero-plain-mobile.jpg"), quality=78)
        context.close()
        for browser in engines.values():
            browser.close()

    request = urllib.request.Request(WEB + "/assets/hero/hero-mobile.mp4", headers={"Range": "bytes=0-99"})
    with urllib.request.urlopen(request) as response:
        report["checks"]["stagingByteRange"] = response.status == 206 and len(response.read()) == 100
finally:
    server.terminate()

(OUT / "brand-and-keyboard.json").write_text(json.dumps(report, indent=2) + "\n")
print("header failures:", [row for row in report["header"] if not row["ok"]])
print(report["checks"])
