"""Read-only acceptance on the pinned Personal archive. No screenshots or quotes."""
import os
from playwright.sync_api import sync_playwright

port=int(os.environ.get("GOZI_PERSONAL_PORT",8787))
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page()
    page.set_default_timeout(90000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(f'http://127.0.0.1:{port}/#/market/overview')
    page.wait_for_selector('#sentiment')
    assert page.evaluate("localResearchMode() && document.querySelector('meta[name=gozi-local]').content==='Historical validation'")
    page.wait_for_function("document.querySelector('#shell-page').innerText.includes('deskriptif')")
    page.click('#sentiment button')
    page.wait_for_selector('.sentiment-track i')
    assert page.evaluate("""async()=>{
      const row=(await privateStatus('/regime')).at(-1);
      return ResearchDesk.fmt(row.score)===document.querySelector('.sentiment-track strong').innerText
        && row.time===market.getSnapshot('IHSG').last_date;
    }""")
    page.locator('.brief-list button').first.click()
    page.wait_for_selector('#intelligence')
    page.get_by_text('Overview order before table sorting',exact=False).wait_for()
    page.evaluate("goziShell.navigate('settings')")
    page.get_by_text('News cache',exact=False).first.wait_for()
    page.evaluate("goziShell.navigate('news')")
    page.select_option('[aria-label="News scope"]','all')
    assert page.locator('.headlines a').count()>0
    assert not errors,errors
    browser.close()
