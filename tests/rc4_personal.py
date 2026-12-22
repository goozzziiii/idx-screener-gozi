"""Read-only owner UAT on the historical loopback archive, without captures."""
import os
from playwright.sync_api import sync_playwright

port=int(os.getenv("GOZI_PERSONAL_PORT",8787))
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=browser.new_page(viewport=dict(width=1440,height=900))
    p.set_default_timeout(30000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(f'http://127.0.0.1:{port}/')
    p.wait_for_function("window.goziShell && !!currentChartData")
    assert p.evaluate("localResearchMode() && document.querySelector('meta[name=gozi-local]').content==='Historical validation'")
    p.evaluate("loadHTFChart('BIPI','1w',0)")
    p.wait_for_function("currentTicker==='BIPI' && activeChartTF==='1w'")
    p.click('#workspace-rail [data-action=screener]')
    p.fill('.compact-scan [aria-label="Ticker or sector"]','ISSP')
    p.locator('.compact-scan .scan-grid tbody').get_by_text('ISSP',exact=True).click()
    p.wait_for_function("""currentTicker==='ISSP' && activeChartTF==='1w'
        && document.querySelector('.scan-grid tr.selected button')?.textContent==='ISSP'""")
    assert not p.locator('.compact-scan .mini-trend').count()
    p.click('#close-scan')
    p.evaluate("""()=>{loadHTFChart('BIPI','1d',0);loadHTFChart('ISSP','1d',0);loadHTFChart('BREN','1d',0)}""")
    p.wait_for_function("currentTicker==='BREN' && activeChartTF==='1d'")
    p.wait_for_timeout(450)
    assert p.evaluate("currentTicker==='BREN' && paneStates[0].ticker==='BREN'")
    p.evaluate("goziShell.navigate('news')")
    p.select_option('[aria-label="News scope"]','ticker')
    assert 'Direct issuer tags · BREN' in p.inner_text('.news-context')
    p.select_option('[aria-label="News scope"]','market')
    assert 'not issuer-specific' in p.inner_text('.news-context')
    assert not errors,errors
    browser.close()
    print('Owner compact selection, rapid switching and issuer scope passed')
