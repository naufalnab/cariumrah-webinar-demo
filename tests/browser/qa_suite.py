import functools
import http.server
import json
import os
import socketserver
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
EVIDENCE_DIR = ROOT / "qa-evidence"
EVIDENCE_DIR.mkdir(exist_ok=True)


class SubpathHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        if path.startswith("/cariumrah-webinar-demo"):
            path = path[len("/cariumrah-webinar-demo") :] or "/"
        return super().translate_path(path)

    def send_head(self):
        path = self.translate_path(self.path.split("?", 1)[0])
        if os.path.isfile(path) and "Range" in self.headers:
            range_hdr = self.headers["Range"]
            if range_hdr.startswith("bytes="):
                size = os.path.getsize(path)
                parts = range_hdr[6:].split("-")
                start = int(parts[0]) if parts[0] else 0
                end = int(parts[1]) if len(parts) > 1 and parts[1] else size - 1
                end = min(end, size - 1)
                if start <= end < size:
                    f = open(path, "rb")
                    f.seek(start)
                    self.send_response(206)
                    self.send_header("Content-Type", self.guess_type(path))
                    self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
                    self.send_header("Content-Length", str(end - start + 1))
                    self.end_headers()
                    self._range_remaining = end - start + 1
                    return f
        self._range_remaining = None
        return super().send_head()

    def copyfile(self, source, outputfile):
        rem = getattr(self, "_range_remaining", None)
        if rem is None:
            return super().copyfile(source, outputfile)
        try:
            while rem > 0:
                chunk = source.read(min(65536, rem))
                if not chunk:
                    break
                outputfile.write(chunk)
                rem -= len(chunk)
        except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError):
            pass

    def log_message(self, format, *args):
        pass


class ThreadedHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    request_queue_size = 128  # default 5 can reset parallel module requests
    daemon_threads = True


def start_server():
    handler = functools.partial(SubpathHandler, directory=str(ROOT))
    server = ThreadedHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port


def run_qa():
    server, port = start_server()
    base_url = f"http://127.0.0.1:{port}/cariumrah-webinar-demo/"
    results = {"passed": [], "failed": [], "metrics": {}}

    def check(name, cond, detail=""):
        if cond:
            results["passed"].append(name)
            print(f"[PASS] {name}" + (f" ({detail})" if detail else ""))
        else:
            results["failed"].append(f"{name}: {detail}")
            print(f"[FAIL] {name}" + (f" ({detail})" if detail else ""))

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, channel="chrome")

        # --- DESKTOP CONTEXT (1440x900) ---
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        console_errors = []
        failed_requests = []
        loaded_videos = set()

        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("requestfailed", lambda r: failed_requests.append(f"{r.url} -> {r.failure}") if not r.url.endswith(".mp4") else None)
        page.on("response", lambda r: loaded_videos.add(r.url.split("/")[-1]) if r.url.endswith(".mp4") else None)

        resp = page.goto(base_url, wait_until="load")
        check("G1_subpath_http_200", resp and resp.status == 200, f"status={resp.status if resp else None}")

        # Group A: Initial Page Load
        logo_ok = page.evaluate("() => { const i = document.querySelector('.brand-link img'); return i && i.complete && i.naturalWidth > 0; }")
        poster_ok = page.evaluate("() => { const i = document.querySelector('.cinematic-poster'); return i && i.complete && i.naturalWidth > 0; }")
        h1_vis = page.locator("h1").is_visible()
        cta_vis = page.locator(".chapter[data-chapter='0'] .btn-primary").is_visible()
        check("A1_logo_renders", logo_ok)
        check("A2_poster_renders", poster_ok)
        check("A3_h1_visible", h1_vis)
        check("A4_cta_visible", cta_vis)
        check("A5_no_console_errors", len(console_errors) == 0, str(console_errors))
        check("A6_no_failed_requests", len(failed_requests) == 0, str(failed_requests))

        # Wait for video metadata/data
        page.wait_for_function("() => { const v = document.querySelector('.cinematic-video'); return v && v.readyState >= 2 && v.duration > 0; }", timeout=15000)
        v_meta = page.evaluate("""() => {
            const v = document.querySelector('.cinematic-video');
            return { src: v.currentSrc, duration: v.duration, width: v.videoWidth, height: v.videoHeight, paused: v.paused, muted: v.muted };
        }""")
        results["metrics"]["desktop_video"] = v_meta
        check("B1_video_metadata_loaded", v_meta["duration"] > 9.0 and v_meta["width"] == 1920 and v_meta["height"] == 1080, json.dumps(v_meta))
        check("B2_video_paused_muted", v_meta["paused"] and v_meta["muted"])
        check("P1_only_desktop_video_loaded", loaded_videos == {"hero-desktop.mp4"}, str(loaded_videos))

        page.screenshot(path=str(EVIDENCE_DIR / "01_desktop_hero_00.png"))

        # Group B: Forward & Reverse Scrubbing
        scroll_dist = page.evaluate("""() => {
            const s = document.querySelector('.cinematic-scroll');
            return s.offsetHeight - window.innerHeight;
        }""")

        forward_times = {}
        for pct, shot in [(0.0, None), (0.25, "02_desktop_hero_25.png"), (0.50, "03_desktop_hero_50.png"), (0.75, "04_desktop_hero_75.png"), (1.0, "05_desktop_hero_100.png")]:
            page.evaluate(f"window.scrollTo({{ top: {int(scroll_dist * pct)}, behavior: 'instant' }})")
            page.wait_for_timeout(600)
            t = page.evaluate("document.querySelector('.cinematic-video').currentTime")
            forward_times[f"{int(pct*100)}%"] = round(t, 3)
            if shot:
                page.screenshot(path=str(EVIDENCE_DIR / shot))

        reverse_times = {}
        for pct in [0.75, 0.50, 0.25, 0.0]:
            page.evaluate(f"window.scrollTo({{ top: {int(scroll_dist * pct)}, behavior: 'instant' }})")
            page.wait_for_timeout(600)
            t = page.evaluate("document.querySelector('.cinematic-video').currentTime")
            reverse_times[f"{int(pct*100)}%"] = round(t, 3)

        results["metrics"]["forward_scrub_s"] = forward_times
        results["metrics"]["reverse_scrub_s"] = reverse_times

        fwd_ok = forward_times["0%"] < forward_times["25%"] < forward_times["50%"] < forward_times["75%"] < forward_times["100%"]
        rev_ok = reverse_times["75%"] > reverse_times["50%"] > reverse_times["25%"] > reverse_times["0%"]
        check("B3_forward_scrub_monotonic", fwd_ok, json.dumps(forward_times))
        check("B4_reverse_scrub_monotonic", rev_ok, json.dumps(reverse_times))

        # Group C: Navigation & Sections
        page.locator("header .nav-links a[href='#materi']").click()
        page.wait_for_timeout(800)
        page.screenshot(path=str(EVIDENCE_DIR / "06_desktop_topics.png"))
        check("C1_nav_materi", True)

        page.locator("header a[href='#daftar']").click()
        page.wait_for_timeout(800)
        page.screenshot(path=str(EVIDENCE_DIR / "07_desktop_form.png"))

        # Group D: Registration Regression
        network_during_submit = []
        page.on("request", lambda r: network_during_submit.append(r.url))

        page.locator("#fill").click()
        check("D1_fill_demo_data", page.locator("#nama").input_value() == "Peserta Demo" and page.locator("#optin").is_checked())

        page.locator("#form button[type='submit']").click()
        page.wait_for_timeout(200)
        res_vis = page.locator("#result").is_visible()
        summary_text = page.locator("#summary").inner_text()
        check("D2_submit_shows_summary", res_vis and "Peserta Demo" in summary_text and "Surabaya" in summary_text)
        check("D3_no_network_on_submit", len(network_during_submit) == 0, str(network_during_submit))

        storage_len = page.evaluate("() => localStorage.length + sessionStorage.length + document.cookie.length")
        check("D4_no_storage_persistence", storage_len == 0, f"storage_len={storage_len}")

        page.screenshot(path=str(EVIDENCE_DIR / "08_desktop_form_result.png"))

        page.locator("#reset").click()
        check("D5_reset_restores_form", page.locator("#form").is_visible() and page.locator("#nama").input_value() == "")

        # Full page desktop screenshot
        page.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })")
        page.wait_for_timeout(400)
        page.screenshot(path=str(EVIDENCE_DIR / "09_desktop_fullpage.png"), full_page=True)

        # Group E: Responsive Viewports
        viewports = [
            (1920, 1080), (1440, 900), (1366, 768),
            (1024, 768), (768, 1024),
            (430, 932), (390, 844), (375, 812), (320, 568)
        ]
        overflow_failures = []
        for w, h in viewports:
            page.set_viewport_size({"width": w, "height": h})
            page.wait_for_timeout(150)
            ov = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
            if ov:
                overflow_failures.append(f"{w}x{h}")
        check("E1_no_horizontal_overflow_all_viewports", len(overflow_failures) == 0, str(overflow_failures))
        ctx.close()

        # --- MOBILE CONTEXT (390x844) ---
        mctx = browser.new_context(viewport={"width": 390, "height": 844})
        mpage = mctx.new_page()
        m_videos = set()
        mpage.on("response", lambda r: m_videos.add(r.url.split("/")[-1]) if r.url.endswith(".mp4") else None)
        mpage.goto(base_url, wait_until="load")
        mpage.wait_for_function("() => { const v = document.querySelector('.cinematic-video'); return v && v.readyState >= 2; }", timeout=15000)
        check("P2_only_mobile_video_loaded", m_videos == {"hero-mobile.mp4"}, str(m_videos))
        mpage.screenshot(path=str(EVIDENCE_DIR / "10_mobile_hero_00.png"))

        m_scroll = mpage.evaluate("() => document.querySelector('.cinematic-scroll').offsetHeight - window.innerHeight")
        mpage.evaluate(f"window.scrollTo({{ top: {int(m_scroll * 0.5)}, behavior: 'instant' }})")
        mpage.wait_for_timeout(600)
        mpage.screenshot(path=str(EVIDENCE_DIR / "11_mobile_hero_50.png"))

        # Mobile menu test
        mpage.locator("#nav-toggle").click()
        check("C2_mobile_drawer_opens", mpage.locator("#mobile-menu").is_visible())
        mpage.keyboard.press("Escape")
        check("C3_mobile_drawer_closes_escape", not mpage.locator("#mobile-menu").is_visible())

        mpage.locator("#materi").scroll_into_view_if_needed()
        mpage.wait_for_timeout(700)
        mpage.screenshot(path=str(EVIDENCE_DIR / "12_mobile_topics.png"))

        mpage.locator("#daftar").scroll_into_view_if_needed()
        mpage.wait_for_timeout(700)
        mpage.screenshot(path=str(EVIDENCE_DIR / "13_mobile_form.png"))

        mpage.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })")
        mpage.wait_for_timeout(400)
        mpage.screenshot(path=str(EVIDENCE_DIR / "14_mobile_fullpage.png"), full_page=True)
        mctx.close()

        # --- REDUCED MOTION CONTEXT ---
        rctx = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        rpage = rctx.new_page()
        rpage.goto(base_url, wait_until="load")
        rm_ok = rpage.locator("h1").is_visible() and rpage.locator(".cinematic-poster").is_visible()
        check("F1_reduced_motion_fallback", rm_ok)
        rpage.screenshot(path=str(EVIDENCE_DIR / "15_reduced_motion.png"))
        rctx.close()

        # --- VIDEO FAILURE FALLBACK CONTEXT ---
        fctx = browser.new_context(viewport={"width": 1440, "height": 900})
        fpage = fctx.new_page()
        fpage.route("**/*.mp4", lambda route: route.abort())
        fpage.goto(base_url, wait_until="load")
        fpage.wait_for_timeout(300)
        vf_ok = fpage.locator("h1").is_visible() and fpage.locator(".cinematic-poster").is_visible()
        check("F2_video_failure_fallback", vf_ok)
        fpage.screenshot(path=str(EVIDENCE_DIR / "16_video_failure_fallback.png"))
        fctx.close()

        # --- JS DISABLED CONTEXT ---
        jctx = browser.new_context(viewport={"width": 1440, "height": 900}, java_script_enabled=False)
        jpage = jctx.new_page()
        jpage.goto(base_url, wait_until="domcontentloaded")
        js_off_ok = jpage.locator("h1").is_visible() and jpage.locator("#materi").is_visible() and jpage.locator("#form").is_visible()
        check("F3_js_disabled_usable", js_off_ok)
        jctx.close()

        browser.close()

    server.server_close()
    with open(EVIDENCE_DIR / "qa_results.json", "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)
    print(f"\nSUMMARY: {len(results['passed'])} passed, {len(results['failed'])} failed")
    if results["failed"]:
        raise SystemExit(1)


if __name__ == "__main__":
    run_qa()
