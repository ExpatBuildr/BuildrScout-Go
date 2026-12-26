"""End-to-end checks at Android size. Run: python tests/test_app.py [screenshot_dir]
Needs Playwright for Python and Chrome. Tests run at the same time, each in its own browser because one browser shares one clipboard."""
import asyncio, functools, http.server, sys, threading, traceback
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else None

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def copyfile(self, *a):
        try: super().copyfile(*a)
        except ConnectionError: pass  # page moved on before the file finished

class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 256  # the default of 5 refuses connections when tests run in parallel

async def add(p, company="", website="", tags=(), notes="", source=""):
    await p.goto(p.base + "#/lead/new")
    if company: await p.fill("#f-company", company)
    if website: await p.fill("#f-website", website)
    for t in tags: await p.click(f'[data-issue="{t}"]')
    if notes: await p.fill("#f-notes", notes)
    if source: await p.select_option("#f-source", source)
    await p.click("form button.primary")
    await expect(p.locator("#list")).to_be_visible()

data = lambda p: p.evaluate("JSON.parse(localStorage['bsg.data']||'{}')")
async def clip(p):
    await expect(p.locator("#toast")).to_contain_text("opied")  # copying is asynchronous
    return await p.evaluate("navigator.clipboard.readText()")

async def directories(p, c):
    await p.click('#view a[href="#/directories"]')
    assert await p.locator("article").count() == 15
    await p.select_option("#pCity", "Frisco"); await p.select_option("#pCat", "Drywall Contractors")
    await p.click('[data-act=copyTerm]'); assert await clip(p) == "Frisco Drywall Contractors"
    await p.click('[data-act=copyCity]'); assert await clip(p) == "Frisco"
    await p.click("summary"); await p.click('[data-copy="Frisco Home Builders"]'); assert await clip(p) == "Frisco Home Builders"
    await p.click('[data-group=commercial]'); assert await p.locator("article").count() == 6
    await c.route("https://web.texoassociation.org/**", lambda r: r.fulfill(body="ok"))
    async with c.expect_page() as n: await p.locator("article a.primary").first.click()
    await (await n.value).wait_for_url("https://web.texoassociation.org/directory/category/primary-type-of-contractor")
    await p.click("#fab")
    assert await p.input_value("#f-source") == "TEXO" and await p.input_value("#f-city") == "Frisco"

async def social(p, c):
    await p.goto(p.base + "#/social"); await p.select_option("#pCity", "Fort Worth")
    hrefs = await p.eval_on_selector_all("#view a[target=_blank]", "a=>a.map(x=>x.href)")
    assert len(hrefs) == 4 + 10 + 4 + 7, len(hrefs)
    assert "https://www.google.com/search?q=Fort%20Worth%20General%20Contractors" in hrefs
    assert "https://www.instagram.com/explore/tags/dfwconstruction/" in hrefs

async def capture(p, c):
    await p.click("#fab")
    await p.evaluate("navigator.clipboard.writeText('Acme Builders LLC\\nwww.acmebuilders.com\\nMenu broken on phone')")
    await p.click("[data-act=paste]"); await expect(p.locator("#toast")).to_contain_text("Filled in")
    assert await p.input_value("#f-company") == "Acme Builders LLC"
    assert await p.input_value("#f-website") == "www.acmebuilders.com"
    assert await p.input_value("#f-notes") == "Menu broken on phone"
    await p.click('[data-issue="Slow website"]'); await p.click('[data-issue="Poor design"]')
    await p.reload()  # Android killing the app must not lose a half-finished entry
    assert await p.input_value("#f-company") == "Acme Builders LLC"
    assert await p.locator("[data-issue][aria-pressed=true]").count() == 2
    await p.click("form button.primary"); await expect(p.locator("article")).to_have_count(1)
    await p.reload(); await expect(p.locator("article")).to_contain_text("acmebuilders.com")
    l = (await data(p))["leads"][0]; assert l["createdAt"] and l["issues"] == ["Slow website", "Poor design"]
    await p.click("#fab"); await p.fill("#f-website", "https://acmebuilders.com/about"); await expect(p.locator("#dupe")).to_contain_text("Already saved")
    await p.click("[data-act=clearDraft]"); await p.click("form button.primary")
    assert len((await data(p))["leads"]) == 1, "empty lead was saved"

async def parser(p, c):
    f = lambda t: p.evaluate("t=>{const r=parseQuick(t);return [r.company,r.website,r.notes]}", t)
    cases = {
        "https://foo.com/a": ["", "https://foo.com/a", ""],
        "Foo Co - https://foo.com - bad menu": ["Foo Co", "https://foo.com", "bad menu"],
        "Smith Construction Co.": ["Smith Construction Co.", "", ""],
        "Foo Co\ninfo@foo.com\nfoo.com": ["Foo Co", "foo.com", "info@foo.com"],
        "Foo Co info@foo.com": ["Foo Co info@foo.com", "", ""],
        "foo.com\nFoo Co\nslow": ["Foo Co", "foo.com", "slow"]}
    for t, want in cases.items():
        got = await f(t); assert got == want, (t, got)
    u = lambda s: p.evaluate("s=>safeUrl(s)", s)
    assert await u("javascript:alert(1)") == "" and await u("foo.com") == "https://foo.com/" and await u("n/a") == ""

async def share(p, c):
    await add(p, "Existing")
    await p.goto(p.base + "#/lead/new"); await p.fill("#f-company", "Half done")
    await p.goto(p.base + "?title=Home%20%7C%20Lone%20Star%20Homes&text=https%3A%2F%2Flonestar.com%2F")
    assert await p.input_value("#f-company") == "Lone Star Homes"
    assert await p.input_value("#f-website") == "https://lonestar.com/"
    assert "?" not in p.url
    assert [l["company"] for l in (await data(p))["leads"]] == ["Existing", "Half done"]

async def manage(p, c):
    await add(p, "Alpha", "alpha.com", ["No website"], source="TEXO")
    await add(p, "Beta", "beta.com", ["Slow website"], "roofing", "Google")
    await add(p, "<img src=x onerror=window.hacked=1>")
    assert await p.evaluate("window.hacked") is None
    cards = p.locator("article")
    await p.fill("#q", "roofing"); await expect(cards).to_have_count(1); await p.fill("#q", "")
    for k, v in (("issue", "No website"), ("source", "TEXO"), ("city", "Dallas"), ("status", "New Lead")):
        await p.select_option(f"[data-f={k}]", v); await expect(cards).to_have_count(3 if k in ("city", "status") else 1)
        await p.click("[data-act=clearFilters]")
    beta = cards.filter(has_text="Beta")
    await beta.get_by_text("Copy URL").click(); assert await clip(p) == "beta.com"
    await beta.get_by_text("Copy Name").click(); assert await clip(p) == "Beta"
    assert await beta.get_by_text("Open Website").get_attribute("href") == "https://beta.com/"
    await beta.get_by_text("Mark Contacted").click(); await expect(beta.locator(".status")).to_have_text("Contacted")
    await beta.locator("a.open").click(); await p.fill("#f-notes", "edited"); await p.select_option("#f-status", "Proposal Sent"); await p.click("form a.primary")
    await p.reload(); await expect(beta).to_contain_text("edited"); await expect(beta.locator(".status")).to_have_text("Proposal Sent")
    await p.goto(p.base + "#/")
    assert [await p.inner_text(s) for s in ("#cSaved", "#cOpp", "#cCon")] == ["3", "2", "1"]
    await p.goto(p.base + "#/leads"); await beta.get_by_text("Delete").click(); await expect(cards).to_have_count(2)
    await p.click("#toast button"); await expect(cards).to_have_count(3)
    await beta.get_by_text("Delete").click(); await p.reload(); await expect(cards).to_have_count(2)

async def notes(p, c):
    for t in ("Check Plano drywall firms", "Call AGC"):
        await p.goto(p.base + "#/note/new"); await p.locator("#noteText").press_sequentially(t); await p.click("#view a.primary")
    cards = p.locator("article"); await expect(cards).to_have_count(2)
    await p.fill("#q", "plano"); await expect(cards).to_have_count(1)
    await cards.get_by_text("Copy").click(); assert await clip(p) == "Check Plano drywall firms"
    await cards.locator("a.open").click(); await p.fill("#noteText", "Plano edited"); await p.click("#view a.primary")
    await p.reload(); await expect(cards).to_have_count(2); await expect(p.locator("#list")).to_contain_text("Plano edited")
    await cards.first.get_by_text("Delete").click(); await expect(cards).to_have_count(1)

async def backup(p, c):
    await add(p, '=HYPERLINK("x")', "a.com", ["Poor design", "Slow website"], 'say "hi", ok')
    await p.goto(p.base + "#/note/new"); await p.fill("#noteText", "a note")
    await p.goto(p.base + "#/backup")
    async def dl(act):
        async with p.expect_download() as d: await p.click(f"[data-act={act}]")
        return Path(await (await d.value).path()).read_text("utf-8")
    csv = await dl("csvLeads"); assert "\"'=HYPERLINK(\"\"x\"\")\"" in csv and 'say ""hi"", ok' in csv and "Slow website; Poor design" in csv
    assert "a note" in await dl("csvNotes") and "a note" in await dl("txtNotes")
    j = await dl("json"); before = await data(p)
    put = lambda s: p.set_input_files("#file", {"name": "b.json", "mimeType": "application/json", "buffer": s.encode()})
    await put(j); await expect(p.locator("#toast")).to_contain_text("0 added, 0 updated")
    await p.evaluate("localStorage.clear()"); await p.reload(); await put(j)
    await expect(p.locator("#toast")).to_contain_text("2 added"); after = await data(p)
    assert after["leads"] == before["leads"] and after["notes"] == before["notes"]
    await put('{"x":1}'); await expect(p.locator("#toast")).to_contain_text("not a BuildrScout Go backup")
    assert (await data(p))["leads"] == before["leads"]

async def offline_install(p, c):
    await p.evaluate("navigator.serviceWorker.ready.then(()=>1)")
    cdp = await c.new_cdp_session(p)
    errs = (await cdp.send("Page.getInstallabilityErrors"))["installabilityErrors"]
    errs = [e for e in errs if e["errorId"] != "in-incognito"]; assert not errs, errs
    m = await cdp.send("Page.getAppManifest"); assert not m["errors"], m["errors"]
    await p.reload(); await c.set_offline(True)
    await p.goto(p.base + "?text=https%3A%2F%2Foff.com"); assert await p.input_value("#f-website") == "https://off.com"

async def layout(p, c):
    await add(p, "A very long construction company name of Dallas Fort Worth LLC", "https://averyveryverylongcontractorwebsiteaddress-dallas.com/some/path", ["Website looks outdated", "Poor mobile experience", "No clear contact information"], "Homepage slider is broken.", "TEXO")
    lid = (await data(p))["leads"][0]["id"]
    for w in (320, 412):
        await p.set_viewport_size({"width": w, "height": 850})
        for name, r in dict(home="", directories="directories", social="social", leads="leads", form="lead/new", edit="lead/" + lid, notes="notes", note="note/new", backup="backup").items():
            await p.goto(p.base + "#/" + r); await p.wait_for_timeout(60)
            assert await p.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{name} scrolls sideways at {w}"
            small = await p.evaluate("[...document.querySelectorAll('button,a.btn,a.chip,select,input:not([hidden]),#nav a')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.height<44||r.width<40)}).map(e=>e.outerHTML.slice(0,80))")
            assert not small, (name, w, small)
            if SHOTS and w == 412: await p.screenshot(path=SHOTS / f"{name}.png")

async def main():
    srv = Server(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/docs/"
    async with async_playwright() as pw:
        gate = asyncio.Semaphore(4)
        async def run(t):
            async with gate:
                b = await pw.chromium.launch(channel="chrome")
                c = await b.new_context(viewport={"width": 412, "height": 850}, has_touch=True, is_mobile=True, permissions=["clipboard-read", "clipboard-write"])
                c.set_default_timeout(7000); p = await c.new_page(); p.base = base; errs = []
                p.on("pageerror", lambda e: errs.append(str(e)))
                try:
                    await p.goto(base); await asyncio.wait_for(t(p, c), 40); assert not errs, errs
                    print("PASS", t.__name__); return True
                except Exception as e: print("FAIL", t.__name__, traceback.format_exc()[-900:], errs); return False
                finally: await b.close()
        res = await asyncio.gather(*map(run, (directories, social, capture, parser, share, manage, notes, backup, offline_install, layout)))
    print(f"{sum(res)}/{len(res)} passed"); sys.exit(not all(res))
asyncio.run(main())
