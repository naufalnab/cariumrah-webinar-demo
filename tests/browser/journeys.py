"""The V003 required journeys against local staging (synthetic data only).

Run: WEBKIT_PATH=... python3 tests/browser/journeys.py
"""
import json
import os
import shutil
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / os.environ.get("EVIDENCE_DIR", "artifacts/cu-mk-004/v003/continuation")
SHOTS = OUT / "screenshots"
SHOTS.mkdir(parents=True, exist_ok=True)
WEB, API = "http://127.0.0.1:4183", "http://127.0.0.1:4184"
ROUTE_BUILD = os.environ.get("WEBINAR_ROUTE_STAGING") == "1"
LANDING = WEB + ("/webinar/hijrah" if ROUTE_BUILD else "/")
results = []


def fetch(url, data=None, headers=None):
    request = urllib.request.Request(url, data=data, headers=headers or {})

    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args):
            return None

    try:
        response = urllib.request.build_opener(NoRedirect).open(request, timeout=10)
        return response.status, response.headers, response.read().decode()
    except urllib.error.HTTPError as error:
        return error.code, error.headers, error.read().decode()


def control(path):
    return json.loads(fetch(f"{API}/staging/{path}")[2])["rows"]


def register(phone, extra=None, origin=WEB, key="11111111-1111-4111-8111-111111111111"):
    body = {"webinar_id": "CU-WBN-001", "consent_version": "1.0", "full_name": "Peserta Uji",
            "domicile": "Surabaya", "whatsapp": phone, "primary_interest": "business",
            "webinar_consent": True, "marketing_consent": False, **(extra or {})}
    status, _, text = fetch(f"{API}/api/register", json.dumps(body).encode(),
                            {"Origin": origin, "Content-Type": "application/json", "Idempotency-Key": key})
    return status, json.loads(text)


def journey(number, name, check):
    try:
        note = check()
        results.append({"id": number, "name": name, "result": "PASS", "note": note or ""})
    except Exception as error:  # record and continue with the other journeys
        results.append({"id": number, "name": name, "result": "FAIL", "note": str(error)[:400]})


def skip(number, name, result, note):
    results.append({"id": number, "name": name, "result": result, "note": note})


def must(condition, message="assertion failed"):
    assert condition, message


def open_page(browser, path="/", **options):
    context = browser.new_context(**options)
    page = context.new_page()
    page.errors = []
    page.on("pageerror", lambda error: page.errors.append(str(error)))
    page.on("console", lambda m: page.errors.append(m.text) if m.type == "error" else None)
    page.goto(LANDING + path.removeprefix("/") if ROUTE_BUILD else WEB + path, wait_until="load")
    return context, page


def fill(page, phone, name="Peserta Uji"):
    live = page.locator("#registration-live")
    expect(live).to_be_visible()
    live.get_by_label("Nama lengkap").fill(name)
    live.get_by_label("Nomor WhatsApp").fill(phone)
    live.get_by_label("Domisili").fill("Surabaya")
    live.get_by_label("Ketertarikan utama").select_option("property")
    live.get_by_role("checkbox").check()
    return live


def run(playwright):
    # ENGINE=webkit runs every journey on WebKit; DEVICE="iPhone 13" adds mobile Safari emulation.
    chromium = getattr(playwright, os.environ.get("ENGINE", "chromium")).launch()
    webkit = playwright.webkit.launch(executable_path=os.environ.get("WEBKIT_PATH") or None)
    desktop = {"viewport": {"width": 1440, "height": 900}}
    if os.environ.get("DEVICE"):
        desktop = dict(playwright.devices[os.environ["DEVICE"]])
    mobile = playwright.devices["iPhone 13"]
    context, page = open_page(chromium, **desktop)

    journey(1, "Landing page on desktop", lambda: expect(page.locator("h1")).to_contain_text("Webinar Hijrah"))

    def on_mobile():
        notes = []
        for engine, device in ((webkit, mobile), (chromium, playwright.devices["Pixel 7"])):
            c, p = open_page(engine, **device)
            expect(p.locator("h1")).to_be_visible()
            must(p.evaluate("document.documentElement.scrollWidth <= innerWidth"), "horizontal overflow")
            notes.append("emulated")
            c.close()
        return "Emulation only, not a physical device"
    journey(2, "Landing page on mobile", on_mobile)

    def cinematic():
        page.wait_for_function("document.querySelector('#cinematic-video').duration > 0", timeout=8000)
        page.evaluate("window.scrollBy(0, 1800)")
        page.wait_for_function("document.querySelector('#cinematic-video').currentTime > 0.5", timeout=8000)
    journey(3, "Cinematic hero scrubs with scroll", cinematic)

    def reduced():
        c, p = open_page(chromium, reduced_motion="reduce", **desktop)
        expect(p.locator(".cinematic-poster")).to_be_visible()
        p.evaluate("window.scrollBy(0, 1800)")
        p.wait_for_timeout(600)
        must(p.evaluate("document.querySelector('#cinematic-video').currentTime") == 0)
        c.close()
    journey(4, "Reduced-motion fallback", reduced)

    def logos():
        for selector in (".brand-link img", ".partner-lockup img", "#jadwal .partner-logo"):
            image = page.locator(selector)
            image.scroll_into_view_if_needed()
            expect(image).to_be_visible()
            page.wait_for_function("s => document.querySelector(s).naturalWidth > 0", arg=selector)
            box = image.bounding_box()
            if "partner" in selector:
                must(abs(box["width"] - box["height"]) < 1, "partner logo distorted")
        page.evaluate("window.scrollTo(0, 0)")
    journey(5, "Both brand logos", logos)
    journey(6, "Speaker names", lambda: [expect(page.locator(".speakers")).to_contain_text(n)
            for n in ("Ustadz Ali Hasan Bawazier", "Ustadz Abay", "Ustadz Rizki")] and None)
    journey(7, "Event date and time", lambda: (expect(page.locator("#jadwal")).to_contain_text("Ahad, 24 Januari 2027"),
            must(page.locator("#jadwal time").get_attribute("datetime") == "2027-01-24T10:00:00+07:00")) and None)

    def canonical():
        status, _, html = fetch(LANDING)
        must(status == 200)
        if ROUTE_BUILD:
            must('href="/webinar/hijrah/css/' in html and 'PROTOTYPE INTERNAL' not in html)
            must(fetch(WEB + "/webinar/hijrah/js/app.js")[0] == 200)
            return "Built canonical path on loopback, not production"
        return "Root preview only; run WEBINAR_ROUTE_STAGING=1 for canonical candidate"
    journey(8, "Local landing route", canonical)
    if os.environ.get("LIVE_CANONICAL_CHECK") == "1":
        journey(36, "Live canonical route", lambda: must(fetch("https://cariumrah.com/webinar/hijrah")[0] == 200))
    else:
        skip(36, "Live canonical route", "NOT_RUN", "Production hold; requires separately approved release")

    def closed_state():
        control("enabled?value=false")
        c, p = open_page(chromium, **desktop)
        expect(p.locator("#daftar [data-registration-state]")).to_contain_text("belum dibuka")
        expect(p.locator("#registration-live")).to_be_hidden()
        expect(p.locator("#form")).to_be_hidden()
        p.locator("#daftar").screenshot(path=str(SHOTS / "state-not-open.png"), animations="disabled")
        c.close()
        control("enabled?value=true")
    journey(9, "Registration closed state", closed_state)

    c, p = open_page(chromium, "/?utm_source=instagram&utm_medium=social&utm_campaign=webinar_hijrah_20270124", **desktop)
    journey(10, "Registration open state in staging", lambda: expect(p.locator("#registration-live")).to_be_visible())

    def valid_indonesian():
        live = fill(p, "0812 3456 7890", "Siti Nur’aini Ünal")
        live.screenshot(path=str(SHOTS / "form-desktop.png"), animations="disabled")
        live.get_by_role("button", name="Daftar Gratis & Masuk Grup WhatsApp").dblclick()
        expect(live.get_by_text("Pendaftaran Berhasil!")).to_be_visible()
        live.screenshot(path=str(SHOTS / "confirmation-desktop.png"), animations="disabled")
        must(control("rows")[0][4] == "+6281234567890")
    journey(11, "Valid Indonesian number (with double click)", valid_indonesian)
    journey(17, "Successful registration is persisted", lambda: must(control("rows")[0][19] == "REGISTERED"))
    journey(18, "Exactly one CRM record", lambda: must(len(control("rows")) == 1, str(len(control("rows")))))

    def automatic_redirect():
        p.wait_for_url("**/staging/group", timeout=8000)
        row = control("rows")[0]
        must(row[20] == "REDIRECT_REQUESTED" and row[21], "redirect not recorded")
    journey(25, "WhatsApp redirect (test destination)", automatic_redirect)
    journey(29, "UTM values persist to the CRM row", lambda: must(control("rows")[0][12:15] ==
            ["instagram", "social", "webinar_hijrah_20270124"], str(control("rows")[0][12:17])))
    c.close()

    def international():
        status, body = register("+966 50 123 4567")
        must(status == 200, str(body))
        must(control("rows")[-1][4] == "+966501234567")
    journey(12, "Valid international number", international)
    journey(13, "Reject invalid number", lambda: must(register("1234")[0] == 400))
    journey(14, "Reject missing required fields", lambda: must(register("081200000001", {"full_name": ""})[0] == 400
            and register("081200000001", {"domicile": " "})[0] == 400))
    journey(15, "Webinar consent is required", lambda: must(register("081200000001", {"webinar_consent": False})[0] == 400))
    journey(16, "Marketing consent is never opted in", lambda: must(
            register("081200000001", {"marketing_consent": True})[0] == 400 and all(r[10] is False for r in control("rows")),
            "marketing consent recorded") or "No marketing option is offered; the server rejects an opt-in")

    control("reset-rate")

    def timeout_retry():
        c, p = open_page(chromium, **desktop)
        seen = []

        def lose_first_reply(route):
            seen.append(1)
            if len(seen) == 1:
                route.fetch()  # server stores it, the browser never gets the reply
                route.abort("timedout")
            else:
                route.continue_()
        p.route("**/api/register", lose_first_reply)
        before = len(control("rows"))
        live = fill(p, "081200000019")
        button = live.get_by_role("button", name="Daftar Gratis & Masuk Grup WhatsApp")
        button.click()
        expect(live.get_by_role("status")).to_contain_text("Koneksi terputus")
        expect(live.get_by_text("Pendaftaran Berhasil!")).to_be_hidden()
        button.click()
        expect(live.get_by_text("Pendaftaran Berhasil!")).to_be_visible()
        must(len(control("rows")) == before + 1, "duplicate row")
        c.close()
    journey(19, "Retry after a lost response", timeout_retry)

    def duplicate():
        before = len(control("rows"))
        must(register("+6281234567890", {"full_name": "Nama Lain"})[0] == 200)
        must(len(control("rows")) == before)
    journey(20, "Duplicate registration keeps one record", duplicate)

    def concurrent():
        from concurrent.futures import ThreadPoolExecutor
        before = len(control("rows"))
        with ThreadPoolExecutor(8) as pool:
            statuses = list(pool.map(lambda _: register("081200000021")[0], range(8)))
        must(statuses == [200] * 8, str(statuses))
        must(len(control("rows")) == before + 1)
    journey(21, "Concurrent submissions", concurrent)

    control("reset-rate")

    def sheets_failure():
        before = len(control("rows"))
        control("fail-sheets?times=1")
        status, body = register("081200000022")
        must(status == 503 and "redirect_url" not in body, str(body))
        must(len(control("rows")) == before)
    journey(22, "Spreadsheet failure shows no success", sheets_failure)

    def reconcile():
        before = len(control("rows"))
        must(len(control("reconcile")) == before + 1)
        must(len(control("reconcile")) == before + 1)
        return "Uses the same confirmLead as scripts/reconcile.js"
    journey(23, "Reconcile an interrupted registration", reconcile)

    def ticket_and_fallback():
        c, p = open_page(webkit, **mobile)
        p.add_init_script("window.__noop = 1")
        live = fill(p, "081200000024")
        live.screenshot(path=str(SHOTS / "form-mobile.png"), animations="disabled")
        must(p.evaluate("document.documentElement.scrollWidth <= innerWidth"), "overflow")
        live.get_by_role("button", name="Daftar Gratis & Masuk Grup WhatsApp").click()
        link = live.get_by_role("link", name="Masuk Grup WhatsApp")
        expect(link).to_be_visible()
        live.screenshot(path=str(SHOTS / "confirmation-mobile.png"), animations="disabled")
        must("/api/whatsapp-redirect?t=" in link.get_attribute("href"))
        link.click()
        p.wait_for_url("**/staging/group")
        c.close()
    journey(24, "Registration ticket is created", ticket_and_fallback)
    journey(26, "Manual fallback link", lambda: must(results[-1]["result"] == "PASS", "see journey 24"))
    journey(30, "Mobile form layout", lambda: must(results[-2]["result"] == "PASS", "see journey 24") or "iPhone 13 emulation in WebKit")
    journey(27, "Reject invalid ticket", lambda: must(fetch(f"{API}/api/whatsapp-redirect?t={'x' * 43}")[0] == 410))

    def expired():
        token = register("081200000028")[1]["redirect_url"]
        control("expire-tickets")
        must(fetch(API + token)[0] == 410)
    journey(28, "Reject expired ticket", expired)

    def unavailable():
        c = chromium.new_context(**desktop)
        p = c.new_page()
        p.route("**/api/registration-status", lambda route: route.abort())
        p.goto(LANDING)
        expect(p.locator("#daftar [data-registration-state]")).to_contain_text("tidak dapat diakses")
        expect(p.locator("#form")).to_be_hidden()
        p.locator("#daftar").screenshot(path=str(SHOTS / "state-unavailable.png"), animations="disabled")
        c.close()
    journey(31, "Unavailable backend state", unavailable)

    journey(32, "No console errors on load and scroll", lambda: must(not page.errors, str(page.errors)))

    def unauthorised():
        control("reset-rate")
        must(register("081200000033", origin="https://bad.example")[0] == 403)
        must(fetch(f"{API}/api/registration-status")[0] == 403)
        must(fetch(f"{API}/api/register")[0] == 405)
        for path in ("/.env", "/server/http.js", "/assets/../server/http.js"):
            must(fetch(WEB + path)[0] == 404, path)
    journey(33, "Unauthorised requests are refused", unauthorised)

    skip(34, "Corporate website regression", "NOT_APPLICABLE", "Covered by the corporate repository's own build and tests")

    def disabled_again():
        control("enabled?value=false")
        must(register("081200000035")[0] == 403)
        closed_state()
    journey(35, "Disabling the feature closes registration", disabled_again)

    context.close()
    chromium.close()
    webkit.close()


if ROUTE_BUILD:
    subprocess.run([shutil.which("npm") or "npm", "run", "build:route"], cwd=ROOT, check=True, env={**os.environ, "API_ORIGIN": ""})
server = subprocess.Popen(["node", "scripts/staging-server.js"] + (["--route"] if ROUTE_BUILD else []), cwd=ROOT, stdout=subprocess.PIPE, text=True,
                          env={**os.environ, "WEB_PORT": "4183", "API_PORT": "4184"})
try:
    server.stdout.readline()
    time.sleep(0.2)
    with sync_playwright() as playwright:
        run(playwright)
finally:
    server.terminate()

results.sort(key=lambda item: item["id"])
(OUT / "journeys.json").write_text(json.dumps(results, indent=2, ensure_ascii=False) + "\n")
for item in results:
    print(item["id"], item["result"], item["name"], "" if item["result"] == "PASS" else item["note"])

if any(item["result"] == "FAIL" for item in results):
    raise SystemExit(1)
