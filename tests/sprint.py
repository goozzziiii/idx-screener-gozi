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
    start = page.evaluate('mainChart.timeScale().getVisibleLogicalRange().from')
    page.reload()
    page.wait_for_function("currentTicker==='TLKM' && !!currentChartData && !switching")
    page.wait_for_timeout(400)
    assert abs(page.evaluate('mainChart.timeScale().getVisibleLogicalRange().from') - start) < 1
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
    assert page.locator("#indicator-studio footer").inner_text()=="Done"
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


def research(page):
    if page.viewport_size['width'] < 768:
        page.click('#mob-nav-screener')
    page.evaluate("switchScreenerTab('all')")
    page.click('#table-controls button:first-child')
    dialog = page.locator('#column-editor')
    dialog.locator('input').nth(6).check()
    dialog.locator('footer>button:last-child').click()
    assert page.locator('#table-header-row').get_by_text('Beta').count()
    page.locator('#table-header-row').get_by_text('Price').click()
    assert page.evaluate("tableState.sort==='close' && tableState.desc")
    assert page.locator('.stock-row').count() <= 60
    page.click('#table-controls button:last-child')
    assert page.evaluate('tablePage===1')
    page.fill('#all-quick-search','BBCA')
    page.click('[title="New tab BBCA"]')
    page.wait_for_function('session.tabs.length===2 && !switching')
    page.click('#command-open')
    page.wait_for_selector('#research .headlines a')
    page.fill('#command-input','NEWS')
    page.keyboard.press('Enter')
    page.fill('#research section input','__nothing__')
    assert 'Tidak ada hasil' in page.inner_text('#research section')
    page.fill('#command-input','FA')
    page.keyboard.press('Enter')
    assert page.locator('#research dt[title]').count() >= 9
    page.keyboard.press('Escape')


def polish(page):
    page.click('#more-toggle')
    page.click('#density-toggle')
    assert page.evaluate("document.body.dataset.density==='Comfortable'")
    page.click('#btn-layout-menu')
    page.click('#layouts')
    page.get_by_text('Save current layout',exact=True).click()
    page.fill('#name-editor input','Saved desk')
    page.click('#name-editor footer>button:last-child')
    assert page.evaluate("preferences.read('layouts2').at(-1).name==='Saved desk'")
    page.reload()
    page.wait_for_function('!!currentChartData && !switching')
    assert page.evaluate("document.body.dataset.density==='Comfortable' && preferences.read('layoutName')==='Saved desk'")
    if page.viewport_size['width'] >= 768:
        page.evaluate("setChartLayout('2h')")
        page.wait_for_function('!!paneStates[1].data')
        page.evaluate("setActivePane(1);document.getElementById('sync-interval').checked=false;updateLayoutSync()")
        page.evaluate("loadHTFChart('BBCA','1w',1)")
        assert page.evaluate("activeChartTF==='1d' && paneStates[1].tf==='1w' && layoutSync.symbol")
        page.reload()
        page.wait_for_function("!!paneStates[1].data")
        assert page.evaluate("currentLayoutMode==='2h' && paneStates[1].tf==='1w' && !layoutSync.interval")
        page.evaluate("setChartLayout('1')")
    assert page.evaluate("document.body.scrollWidth<=innerWidth")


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
        research(page)
        polish(page)
        assert not errors,errors
        print('Sprint passed',width)
        page.close()
