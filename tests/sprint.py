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


def studio(page):
    page.keyboard.press('?')
    page.fill('#keyboard-help [name="Fit history"]','l')
    page.click('#keyboard-help footer>button:last-child')
    assert 'unique' in page.inner_text('#keyboard-help output')
    page.keyboard.press('Escape')
    page.evaluate("openIndSettingsModal('ma1')")
    assert page.locator('#indicator-modal').is_visible()
    page.evaluate("closeIndSettingsModal();indicatorStudio()")
    before = page.evaluate('activeLayers()[0]')
    page.locator('#indicator-studio [title="Move down"]').first.click()
    assert page.evaluate('activeLayers()[1]') == before
    page.keyboard.press('Escape')
    page.evaluate("createDrawing([{id:'probe',type:'hline',color:'#ffffff',width:2,p1:{price:5500,time:currentChartData.candles.at(-4).time}}]);selectDrawing('probe');editObject('probe')")
    page.fill('#object-info [name=name]','Support')
    page.fill('#object-info [name=group]','Levels')
    page.click('#object-info footer>button:last-child')
    page.evaluate('toggleObjectTreeModal()')
    page.fill('#object-filter','Levels')
    assert 'Support' in page.text_content('#object-tree-list')
    page.keyboard.press('Escape')
    page.evaluate("selectDrawing('probe');drawingStyles()")
    page.locator('#drawing-styles section button').first.click()
    assert page.evaluate("preferences.read('drawDefault2_hline').width===2")
    page.keyboard.press('Alt+d')
    assert page.evaluate('loadDrawingsList().length===2')
    page.keyboard.press('Control+z')
    assert page.evaluate('loadDrawingsList().length===1')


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
        studio(page)
        assert not errors,errors
        print('Sprint passed',width)
        page.close()
