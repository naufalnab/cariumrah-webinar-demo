"""Exercise the actual static page with an isolated HTTP API mock."""
import json
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / os.environ.get("EVIDENCE_DIR", "artifacts/cu-mk-004/v003/continuation") / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)
TOKEN = "x" * 43
ROUTE = f"/api/whatsapp-redirect?t={TOKEN}"

class Server(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, *_):
        pass

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            pass

# The page loads many modules at once; the default backlog of 5 can reset connections.
ThreadingHTTPServer.request_queue_size = 128
server = ThreadingHTTPServer(("127.0.0.1", 0), Server)
threading.Thread(target=server.serve_forever, daemon=True).start()
origin = f"http://127.0.0.1:{server.server_port}"

def run(browser, context_options, label):
    context = browser.new_context(**context_options)
    page = context.new_page()
    submissions, redirects, errors = [], [], []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(origin, wait_until="domcontentloaded")
    expect(page.locator("#registration-live")).to_be_hidden()
    page.screenshot(path=str(OUT / f"{label}-baseline.png"), animations="disabled")
    page.route("**/js/funnel-config.js", lambda route: route.fulfill(
        content_type="text/javascript", body=f"export const apiOrigin = '{origin}';"))
    page.route("**/api/registration-status", lambda route: route.fulfill(json={
        "enabled": True, "webinar_id": "CU-WBN-001", "consent_version": "1.0"}))

    def register(route):
        submissions.append(route.request.post_data_json)
        if len(submissions) == 1:
            route.fulfill(status=503, json={"message": "Layanan sedang mengalami gangguan. Silakan coba lagi."})
        else:
            route.fulfill(json={"registration_status": "REGISTERED", "redirect_url": ROUTE})

    def redirect(route):
        redirects.append(route.request.url)
        route.fulfill(content_type="text/plain", body="Mock WhatsApp destination")

    page.route("**/api/register", register)
    page.route("**/api/whatsapp-redirect?*", redirect)
    page.goto(origin + "/?utm_source=instagram&utm_content=bio", wait_until="domcontentloaded")
    live = page.locator("#registration-live")
    expect(live).to_be_visible()
    expect(page.locator(".prototype-bar")).to_be_hidden()
    expect(page.locator("#registration-privacy-answer")).to_contain_text("menyimpan data")
    assert page.locator('a[href="#registration-live"]').count() >= 5
    if context_options.get("is_mobile"):
        live.scroll_into_view_if_needed()
    else:
        page.locator('a[href="#registration-live"]').filter(visible=True).first.click()
    expect(live.get_by_role("heading").first).to_have_text("Daftar Webinar Hijrah ke Madinah")
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")

    submit = live.get_by_role("button", name="Daftar & Masuk Grup WhatsApp")
    submit.click()
    assert not submissions
    live.get_by_label("Nama lengkap").fill("Peserta Uji")
    live.get_by_label("Nomor WhatsApp").fill("081234567890")
    live.get_by_label("Domisili").fill("Surabaya")
    live.get_by_label("Ketertarikan utama").select_option("business")
    live.get_by_role("checkbox").check()
    page.screenshot(path=str(OUT / f"{label}-form.png"), animations="disabled")
    submit.click()
    expect(live.get_by_role("status")).to_contain_text("gangguan")
    expect(live.get_by_label("Nama lengkap")).to_have_value("Peserta Uji")
    assert not redirects
    submit.click()
    expect(live.get_by_text("Pendaftaran Berhasil!")).to_be_visible()
    assert submissions[0]["attribution"]["utm_source"] == "instagram"
    if label == "desktop-chromium":
        live.get_by_role("link", name="Masuk Grup WhatsApp").click()
    page.wait_for_url("**/api/whatsapp-redirect?*")
    assert len(redirects) == 1
    assert not errors, errors
    context.close()
    return {"scenario": label, "status": "passed"}

with sync_playwright() as playwright:
    chromium = playwright.chromium.launch()
    webkit = playwright.webkit.launch(executable_path=os.environ.get("WEBKIT_PATH") or None)
    results = [
        run(chromium, {"viewport": {"width": 1440, "height": 900}}, "desktop-chromium"),
        run(chromium, {**playwright.devices["Pixel 7"], "reduced_motion": "reduce"}, "mobile-chromium"),
        run(webkit, playwright.devices["iPhone 13"], "mobile-webkit"),
    ]
    print(json.dumps(results))
server.shutdown()
