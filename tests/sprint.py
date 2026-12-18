"""Acceptance for the Graphite sprint, using isolated browser profiles."""
import os
from playwright.sync_api import sync_playwright


def advanced(page):
    assert page.evaluate("pinnedTickers.join() === 'BBCA,TLKM'")
    page.evaluate("chooseList(lists.items.push({name:'Second',symbols:[]})-1)")
    page.evaluate("togglePinTicker(new Event('click'),'BBRI')")
    page.click('#add-chart')
    page.wait_for_function('!switching && session.tabs.length===2')
    page.evaluate("loadHTFChart('TLKM','1w',0)")
    page.click('#tab-options')
    page.fill('#tab-editor input','Weekly')
    page.click('#tab-editor footer > button:last-child')
    page.evaluate("zoomChart(54)")
    page.wait_for_timeout(200)
    page.reload()
    page.wait_for_function("currentTicker==='TLKM' && !!currentChartData && !switching")
    assert page.evaluate("activeChartTF==='1w' && activeTab().name==='Weekly' && pinnedTickers.join()==='BBRI'")
    assert page.evaluate("lists.items[0].symbols.join()==='BBCA,TLKM'")
    page.locator('#chart-tabs [aria-selected=true]').press('ArrowLeft')
    page.wait_for_function("currentTicker==='BBCA' && !switching")
    page.evaluate("moveTab(1,0);closeTab(0)")
    assert page.evaluate("session.tabs.length===1 && activeTab().ticker==='BBCA'")
    page.evaluate('applyLayout(presets[3])')
    assert not page.locator('#left-drawing-bar').is_visible()
    page.evaluate('applyLayout(presets[0])')
    if page.viewport_size['width'] >= 768:
        page.evaluate("setChartLayout('4')")
        page.wait_for_function("paneStates.every(p=>p.data)")
        page.evaluate("document.getElementById('sync-symbol').checked=true;updateLayoutSync()")
        page.wait_for_function("paneStates.every(p=>p.ticker==='BBCA')")
        page.wait_for_timeout(300)
        page.evaluate('zoomChart(32)')
        page.wait_for_function("Math.abs(mainChart.timeScale().getVisibleLogicalRange().from-currentChartData.candles.length+32)<1 && chartAt(3).timeScale().getVisibleRange().from===mainChart.timeScale().getVisibleRange().from")
        assert page.evaluate("chartAt(3).timeScale().getVisibleRange().from===mainChart.timeScale().getVisibleRange().from")
        page.evaluate("setChartLayout('1')")
        assert page.evaluate("Object.values(subChartsMulti).every(v=>!v)")


with sync_playwright() as engine:
    browser = engine.chromium.launch(executable_path='/usr/bin/chromium')
    for width,height in [(1440,900),(390,844),(1920,1080)]:
        page = browser.new_page(viewport=dict(width=width,height=height))
        page.set_default_timeout(7000)
        errors = []
        page.on('pageerror',lambda e:errors.append(e.stack))
        page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        page.add_init_script("""localStorage.setItem('gozi_pinned_tickers','["BBCA","TLKM"]')""")
        page.goto(os.getenv('GOZI_TEST_URL','http://127.0.0.1:8000/'))
        page.wait_for_function('!!currentChartData && !switching')
        advanced(page)
        assert not errors,errors
        print('Sprint passed',width)
        page.close()
