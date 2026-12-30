"""Read-only whole-universe browser check. Historical loopback only, no captures."""
import os
from time import perf_counter
from playwright.sync_api import sync_playwright

base='http://127.0.0.1:'+str(int(os.getenv('GOZI_PERSONAL_PORT',8787)))+'/'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page(viewport=dict(width=1440,height=900))
    p.set_default_timeout(120000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda req:errors.append('nonlocal request') if not req.url.startswith(base) else None)
    p.goto(base+'#/research/factors')
    p.wait_for_function("window.goziShell && !!currentChartData")
    assert p.evaluate("localResearchMode() && document.querySelector('meta[name=gozi-local]').content==='Historical validation'")
    p.select_option('[aria-label="Study universe"]','all')
    started=perf_counter()
    p.get_by_text('Calculate',exact=True).first.click()
    p.wait_for_selector('.factor-scroll tbody tr')
    print('All symbols 63 sessions',p.locator('.factor-band strong').nth(1).inner_text(),round(perf_counter()-started,2),'seconds')
    assert p.locator('.factor-scroll tbody tr').count()==25
    p.get_by_text('Next',exact=True).click()
    assert '26–50' in p.locator('.factor-results').inner_text()
    p.evaluate("goziShell.navigate('screener')")
    p.wait_for_function("document.querySelector('.intel [role=status]').innerText.includes('matches')")
    p.select_option('[aria-label=Presentation]','matrix')
    p.locator('.scan-grid').get_by_text('Next',exact=True).click()
    assert '26–50' in p.locator('.scan-grid').inner_text()
    assert p.locator('.scan-grid tbody td small').count()>0
    p.select_option('[aria-label=Presentation]','table')
    p.select_option('[aria-label=Preset]','Top quartile + positive excess')
    p.wait_for_function("document.querySelector('.intel [role=status]').innerText.includes('matches') && document.querySelector('.scan-grid tbody tr')")
    print('Ranked',p.locator('.intel [role=status]').inner_text())
    assert 'Daily mid-percentile' in p.locator('.intel').inner_text()
    p.locator('.open-factors').click()
    p.wait_for_selector('.factor-scroll tbody tr')
    assert p.input_value('[aria-label="Study universe"]')=='matches'
    assert not errors,errors
    print('Private universe and ranking round-trip passed')
