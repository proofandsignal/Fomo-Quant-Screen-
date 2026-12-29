"""Chrome smoke for PREMIUM-012. Synthetic demo only; never use real accounts."""
import subprocess,shutil,time,sys
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
PORT=39521
URL=f"http://127.0.0.1:{PORT}/"

def main():
    srv=subprocess.Popen([sys.executable,"-m","http.server",str(PORT),"--bind","127.0.0.1"],cwd=ROOT,
                         stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        for i in range(30):
            try:
                with urlopen(URL,timeout=1) as r:
                    if r.status==200:break
            except OSError:time.sleep(.2)
        else:raise AssertionError("Static browser QA server failed")
        with sync_playwright() as p:
            chrome=shutil.which("google-chrome") or shutil.which("chromium")
            assert chrome, "Chrome unavailable"
            browser=p.chromium.launch(headless=True,executable_path=chrome,args=["--no-sandbox","--disable-dev-shm-usage"])
            for width in [1280,390]:
                page=browser.new_page(viewport={"width":width,"height":820})
                errors=[]
                external=[]
                page.on("pageerror",lambda e: errors.append(str(e)))
                page.on("request",lambda req: external.append(req.url) if not req.url.startswith(URL) else None)
                page.goto(URL+"quant-market-lab.html",wait_until="domcontentloaded")
                expect(page.locator("#fomo-partner-slot")).to_be_visible()
                expect(page.locator("#fomo-partner-slot")).to_contain_text("Referral link pending")
                assert page.locator("#fomo-partner-slot a").count()==0
                expect(page.locator('a[href="./premium-demo.html"]').first).to_be_visible()
                expect(page.locator("#calculator")).to_be_attached()
                page.goto(URL+"quant-client-demo.html",wait_until="domcontentloaded")
                expect(page.locator("#client-marketing")).not_to_be_checked()
                expect(page.locator("#client-product")).not_to_be_checked()
                page.locator("#client-marketing").check()
                expect(page.locator("#client-marketing-state")).to_contain_text("DEMO OPTED IN")
                page.locator("#client-withdraw").click()
                expect(page.locator("#client-marketing")).not_to_be_checked()
                expect(page.locator("#client-product")).not_to_be_checked()
                page.locator("#client-scenario").select_option("DEMO-B")
                page.locator("#client-add").click()
                expect(page.locator("#client-watchlist")).to_contain_text("Holder concentration")
                page.goto(URL+"quant-admin-demo.html",wait_until="domcontentloaded")
                expect(page.locator("#admin-rows tr")).to_have_count(3)
                expect(page.get_by_role("button",name="Send campaign — LOCKED")).to_be_disabled()
                expect(page.get_by_role("button",name="Export customer data — LOCKED")).to_be_disabled()
                assert not external,external
                assert not errors,errors
                over=page.evaluate("document.documentElement.scrollWidth-window.innerWidth")
                assert over<=2,f"Portal {width}px overflows by {over}px"
                page.close()
            browser.close()
        print("FOMO_PREMIUM012_PORTALS_BROWSER_PASS: Premium bridge, offline affiliate placeholder, client opt-in/withdraw, fictional admin, 390px mobile, no browser egress")
    finally:
        srv.terminate()
        try:srv.wait(timeout=3)
        except subprocess.TimeoutExpired:srv.kill()

if __name__=="__main__":main()
