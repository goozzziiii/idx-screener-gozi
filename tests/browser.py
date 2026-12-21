"""Run against a local static server with Chromium and Python Playwright."""
import os
from playwright.sync_api import sync_playwright


def migration(page):
    # Seed the old per-timeframe contract before any drawing writes.
    page.evaluate("""()=>{
      for (const tf of ['1d','1w','1m']) {
        localStorage.setItem('gozi_bbg_draw_BBCA_'+tf,JSON.stringify([{
          id:'old_'+tf,type:'hline',color:'#fb8b1e',width:1.5,dash:'',
          p1:{price:5550,logical:15,time:fullTickerJson[tf].candles[15].time}
        }]));
      }
      renderDrawings();
    }""")
    assert page.evaluate("loadDrawingsList()[0].id==='old_1d'")
    page.evaluate("selectDrawing('old_1d');updateSelectedObjProp('color','#ff0000')")
    page.reload()
    page.wait_for_function("!!currentChartData")
    assert page.evaluate("""drawingArchive().length===3 && loadDrawingsList()[0].color==='#ff0000'
        && JSON.parse(localStorage.getItem('gozi_bbg_draw_BBCA_1d'))[0].color==='#fb8b1e'""")
    page.evaluate("toggleSingleDrawingVisibility('old_1d')")
    assert page.locator('#drawing-svg g').count() == 0
    page.evaluate("toggleSingleDrawingVisibility('old_1d')")
    assert page.locator('#drawing-svg g').count() == 1
    page.evaluate("""()=>{
      for (const tf of ['1d','1w','1m']) localStorage.removeItem('gozi_bbg_draw_BBCA_'+tf);
      localStorage.removeItem('gozi_draw_v2_BBCA');
    }""")
    page.reload()
    page.wait_for_function("!!currentChartData")


def tools(page):
    box = page.locator('#drawing-svg').bounding_box()
    x, y = box['x'] + box['width']*.55, box['y'] + box['height']*.64
    for tool in ['trendline', 'extline', 'rect', 'rr', 'vline', 'text', 'measure']:
        page.click('#tool-'+tool)
        if tool == 'text':
            page.once('dialog', lambda dialog: dialog.accept('Note <1>'))
        page.mouse.click(x, y)
        if tool not in ['text', 'vline']:
            page.mouse.click(x+65, y-65)
        if tool == 'measure':
            assert page.evaluate("!pendingPoint && activeDrawTool==='cursor'")
            continue
        assert page.evaluate('tool=>loadDrawingsList().at(-1).type===tool', tool)
        assert page.locator('#drawing-svg .chosen').count()==1
        if tool=='trendline':
            anchor=page.locator('#drawing-svg circle').last.bounding_box()
            original=page.evaluate("loadDrawingsList().at(-1).p2.time")
            page.mouse.move(anchor['x']+anchor['width']/2,anchor['y']+anchor['height']/2)
            page.mouse.down()
            page.mouse.move(x+110,y-45,steps=4)
            page.mouse.up()
            assert original!=page.evaluate("loadDrawingsList().at(-1).p2.time")
        page.evaluate("openUniversalDrawingModal()")
        prop=page.locator('#universal-drawing-modal')
        prop.get_by_text('Coordinates', exact=True).click()
        prop.get_by_text('Apply', exact=True).click()
        assert not prop.is_visible()
        page.evaluate("deleteSelectedDrawing()")
        assert page.evaluate("!loadDrawingsList().length")


def graphite(page, width):
    for selector in ('#terminal-top-header', '#chart-top-toolbar', '#market-breadth-strip'):
        assert page.locator(selector).evaluate('el=>el.scrollWidth<=el.clientWidth+1'), selector
    for command in ('DES','FA','NEWS'):
        if width < 768:
            page.click('#more-toggle')
        target = f'[data-research="{command}"]' if width < 768 else f'#workspace-rail [data-action="{command}"]'
        page.locator(target).click()
        assert page.locator('#research').is_visible()
        assert not page.locator('#more-menu').is_visible()
        page.click('#dismiss')
    page.click('#more-toggle')
    page.click('#more-menu #btn-replay-mode')
    assert page.evaluate("""isReplayActive &&
      document.querySelector('#chart-price-lbl').textContent==='Rp '+chartPrice(currentChartData.candles.at(-1).close) &&
      document.querySelector('#quote-date').textContent.includes('Replay')""")
    page.evaluate('exitReplayMode()')
    assert page.evaluate("""document.querySelector('#chart-price-lbl').textContent===
        'Rp '+chartPrice(candleSeries.data().at(-1).close)""")
    if width >= 768:
        page.click('#workspace-rail [data-action=screener]')
        assert page.locator('.compact-scan').is_visible()
        page.click('#workspace-rail [data-action=all]')
        page.click('#workspace-rail [data-action=all]')
        page.reload()
        page.wait_for_function("!!currentChartData")
        assert not page.locator('#screener-drawer').is_visible()
        page.click('#workspace-rail [data-action=screener]')
        page.click('#workspace-rail [data-action=all]')
        grip = page.locator('#resizer-1').bounding_box()
        page.mouse.move(grip['x']+30, grip['y']+2)
        page.mouse.down()
        page.mouse.move(grip['x']+30, grip['y']-15)
        page.mouse.up()
        assert page.evaluate("preferences.read('pane-rsi-wrap') > 112")
        page.evaluate('restoreWorkspace()')
    page.click('#more-toggle')
    page.click('#more-menu [onclick="openBacktestStudio()"]')
    assert page.locator('#backtest-workspace header').evaluate('el=>el.clientWidth>=el.scrollWidth')
    page.click('#backtest-workspace [onclick="closeBacktestStudio()"]')


def workspace(page):
    page.click('#tools-toggle')
    assert not page.locator('#left-drawing-bar').is_visible()
    page.click('#tools-toggle')
    assert page.locator('#left-drawing-bar').is_visible()
    desktop = page.viewport_size['width'] > 767
    if desktop:
        page.evaluate("toggleScreenerDrawer()")
    page.evaluate('zoomChart(55)')
    page.wait_for_timeout(100)
    before = page.evaluate('mainChart.timeScale().getVisibleLogicalRange()')
    page.click('#btn-chart-fullscreen')
    page.wait_for_selector('#fs-ticker-hud')
    page.keyboard.press('Escape')
    page.wait_for_selector('#chart-top-toolbar')
    assert not page.locator('#screener-drawer').is_visible()
    after = page.evaluate('mainChart.timeScale().getVisibleLogicalRange()')
    assert abs(before['from']-after['from']) < 1, (before,after)
    if desktop:
        page.evaluate("toggleScreenerDrawer()")
    page.evaluate("zoomChart(85)")
    page.wait_for_timeout(150)
    page.screenshot(path='/tmp/gozi-'+str(page.viewport_size['width'])+'.png')


def settings(page):
    page.evaluate("openChartSettingsModal()")
    dialog = page.locator('#chart-settings-modal')
    dialog.locator('[name=precision]').select_option('2')
    assert page.evaluate('candleSeries.options().priceFormat.precision===2')
    dialog.get_by_text('Status line', exact=True).click()
    dialog.locator('[name=ohlc]').uncheck()
    assert not page.locator('#leg-o').is_visible()
    dialog.get_by_text('Scales and lines', exact=True).click()
    dialog.locator('[name=mode]').select_option('1')
    assert page.evaluate("mainChart.priceScale('right').options().mode===1")
    dialog.get_by_text('Canvas', exact=True).click()
    dialog.locator('[name=vertical]').uncheck()
    assert page.evaluate("!mainChart.options().grid.vertLines.visible")
    dialog.get_by_text('Cancel', exact=True).click()
    assert page.evaluate("chartStyle.precision==='0' && chartStyle.vertical && chartStyle.ohlc")
    page.evaluate("openChartSettingsModal()")
    dialog.locator('[name=wick]').uncheck()
    dialog.get_by_text('Apply', exact=True).click()
    page.reload()
    page.wait_for_function("!!currentChartData")
    assert page.evaluate('!candleSeries.options().wickVisible')
    page.evaluate("openChartSettingsModal()")
    dialog.get_by_text('Reset defaults', exact=True).click()
    dialog.get_by_text('Apply', exact=True).click()
    assert page.evaluate('candleSeries.options().wickVisible')


def commands(page):
    dialog = page.locator('#research')

    def run(line):
        page.fill('#command-input', line)
        page.keyboard.press('Enter')

    page.keyboard.press('Control+k')
    assert dialog.is_visible()
    run('idx:bbri.jk')
    page.wait_for_selector('#research h2:has-text("BBRI")')
    assert page.evaluate("currentTicker==='BBRI'")
    assert dialog.evaluate('e=>e.scrollWidth<=e.clientWidth')
    run('FA BBCA')
    page.wait_for_selector('#research dt:has-text("PER")')
    run('NEWS')
    page.wait_for_selector('#research a')
    run('BAD SYMBOL')
    assert 'HELP' in dialog.inner_text()
    run('CHART TLKM')
    page.wait_for_selector('#research', state='hidden')
    assert page.evaluate("currentTicker==='TLKM'")
    page.keyboard.press('Control+k')
    page.keyboard.press('Escape')
    assert not dialog.is_visible()
    page.click('#command-open')
    run('SCAN')
    assert page.locator('#screener-drawer').is_visible()


def regression(page):
    page.evaluate("toggleTheme();openSymbolSearch('BBCA')")
    assert page.locator('#symbol-search-modal').is_visible()
    page.evaluate("closeSymbolSearch();toggleSyariahOnly();toggleSyariahOnly()")
    assert page.evaluate("!isDark && renderedTickersList.length > 0")
    page.fill('#all-quick-search', 'TLKM')
    page.wait_for_function("renderedTickersList.length===1 && renderedTickersList[0]==='TLKM'")
    assert 'TLKM' in page.locator('#stock-list').inner_text()
    assert 'BBCA' not in page.locator('#stock-list').inner_text()
    page.fill('#all-quick-search', '')
    page.evaluate("setIndicatorActive('instVwap',true);setIndicatorActive('autoHarmonic',true)")
    assert page.evaluate("isIndShown('instVwap') && isIndShown('autoHarmonic')")
    page.click('#tool-hline')
    box = page.locator('#drawing-svg').bounding_box()
    page.mouse.click(box['x'] + box['width']/2, box['y'] + box['height']/2)
    assert page.evaluate('loadDrawingsList().length===1')
    page.keyboard.press('Control+z')
    assert page.evaluate('loadDrawingsList().length===0')
    page.keyboard.press('Control+y')
    assert page.evaluate('loadDrawingsList().length===1')
    x, y = box['x'] + box['width']/2, box['y'] + box['height']/2
    def line_y():
        return box['y'] + page.evaluate("chartCoordToPixel(loadDrawingsList()[0].p1).y")

    old = line_y()
    page.mouse.move(x, old)
    page.mouse.down()
    page.mouse.move(x, old+55, steps=4)
    page.mouse.up()
    assert line_y() > old+20
    page.keyboard.press('Control+z')
    assert abs(line_y()-old) < 1
    page.mouse.dblclick(x, line_y())
    prop = page.locator('#universal-drawing-modal')
    prop.locator('[name=width]').fill('4')
    prop.get_by_text('Apply', exact=True).click()
    assert page.evaluate("loadDrawingsList()[0].width===4")
    page.mouse.click(x, line_y(), button='right')
    page.locator('.draw-menu').get_by_text('Duplicate').click()
    assert page.evaluate("loadDrawingsList().length===2")
    page.evaluate("drawingMenu(selectedDrawId,100,100)")
    page.locator('.draw-menu').get_by_text('Lock').click()
    page.evaluate("deleteSelectedDrawing()")
    assert page.evaluate("loadDrawingsList()[1].locked")
    page.keyboard.press('Control+z')
    page.keyboard.press('Control+z')
    assert page.evaluate("loadDrawingsList().length===1")
    page.evaluate("selectDrawing(loadDrawingsList()[0].id);openUniversalDrawingModal()")
    prop.locator('[name=label]').fill('Support <BBCA>')
    prop.locator('[name=opacity]').fill('75')
    prop.get_by_text('Coordinates', exact=True).click()
    prop.locator('[name=price]').fill('5600')
    prop.get_by_text('Visibility', exact=True).click()
    prop.locator('[name="1w"]').check()
    prop.get_by_text('Apply', exact=True).click()
    assert page.evaluate("loadDrawingsList()[0].p1.price===5600")
    page.click('#tool-fib')
    page.mouse.click(x-70, y+50)
    page.mouse.click(x+100, y-55)
    page.click('#sel-obj-edit-fib')
    prop.get_by_text('+ Add level').click()
    prop.locator('[name=ratio]').last.fill('1.618')
    prop.locator('[name=enabled]').first.uncheck()
    prop.locator('[name=fill]').check()
    prop.locator('[name=reverse]').check()
    prop.get_by_text('Templates', exact=True).click()
    prop.locator('[name=name]').fill('Desk')
    prop.locator('[name=saveDefault]').check()
    prop.get_by_text('Apply', exact=True).click()
    assert page.evaluate("preferences.read('fibDefault').reverse && preferences.read('fibTemplates').Desk.fill")
    assert '161.8%' in page.locator('#drawing-svg').text_content()
    assert page.locator('#drawing-svg rect[fill-opacity]').count() == 6
    page.click('#sel-obj-edit-fib')
    prop.get_by_text('Templates', exact=True).click()
    prop.get_by_text('Reset defaults').click()
    prop.get_by_text('Desk', exact=True).click()
    prop.get_by_text('Levels', exact=True).click()
    assert prop.locator('[name=ratio]').last.input_value() == '1.618'
    prop.locator('[title="Remove level"]').last.click()
    prop.get_by_text('Apply', exact=True).click()
    assert '161.8%' not in page.locator('#drawing-svg').text_content()
    page.evaluate('deleteSelectedDrawing()')
    for tf in ('1w', '1m', '1d'):
        page.evaluate("tf => loadHTFChart('BBCA',tf,0)", tf)
        assert page.locator('#drawing-svg g[data-object]').count() == (0 if tf=='1m' else 1)
        if tf=='1w':
            assert 'Support <BBCA>' in page.locator('#drawing-svg').text_content()
        assert page.evaluate("tf=>currentChartData.tf===tf && currentChartData.candles.length>0", tf)
    assert page.evaluate("!!currentChartData.crt && loadDrawingsList().length===1")
    page.evaluate("toggleReplayMode();stepReplayBar(1)")
    assert page.evaluate("isReplayActive && currentChartData.candles.length<fullTickerJson['1d'].candles.length")
    page.evaluate("exitReplayMode();openBacktestStudio()")
    assert page.locator('#backtest-workspace').is_visible()
    page.evaluate("runBacktestEngine()")
    assert not page.locator('#bt-script-error').is_visible()
    assert page.locator('#bt-kpi-trades').inner_text().isdigit()
    page.evaluate("closeBacktestStudio()")
    assert page.evaluate("""async()=>{
        const old = market.getCandles;
        market.getCandles = async s=>{
            if(s==='TLKM') await new Promise(r=>setTimeout(r,250));
            return old(s);
        };
        await Promise.all([loadHTFChart('TLKM','1d'),loadHTFChart('BBRI','1w')]);
        market.getCandles = async()=>null;
        await loadHTFChart('BBCA','1d');
        market.getCandles=old;
        return currentTicker==='BBRI' && fullTickerJson.ticker==='BBRI' && currentChartData.tf==='1w';
    }""")
    grip = page.locator('#screener-drawer-resizer').bounding_box()
    page.mouse.move(grip['x'] + 1, grip['y'] + 30)
    page.mouse.down()
    page.mouse.move(grip['x'] + 60, grip['y'] + 30)
    page.wait_for_timeout(250)
    page.mouse.up()
    assert page.evaluate("preferences.read('width-'+activeScreenerTab) > 320 && preferences.read('width-'+activeScreenerTab) < 540")
    page.evaluate("setChartLayout('2v')")
    page.reload()
    page.wait_for_function("currentLayoutMode==='2v' && !!paneStates[1].data")
    assert page.evaluate("currentTicker==='BBRI' && activeChartTF==='1w' && loadDrawingsList().length===0")
    page.evaluate("loadHTFChart('BBCA','1d',0)")
    assert page.evaluate('!isDark && loadDrawingsList().length===1')


def graphite_pro(page, width):
    page.set_default_timeout(5000)
    if width < 768:
        page.click('#rail-toggle')
    watch = page.locator('#workspace-rail [data-action=watch]')
    watch.press('ArrowDown')
    assert page.evaluate("document.activeElement.dataset.action==='all'")
    watch.press('Enter')
    assert page.evaluate("activeScreenerTab==='watch'")
    if width >= 768:
        page.reload()
        page.wait_for_function("!!currentChartData && activeScreenerTab==='watch'")
        assert watch.get_attribute('aria-expanded') == 'true'
    page.evaluate("switchScreenerTab('all')")
    if width < 768:
        page.click('#mob-nav-chart')
    page.wait_for_timeout(350)
    plot = page.locator('#drawing-svg').bounding_box()
    page.click('#tool-hline')
    y = plot['y'] + plot['height']*.62
    page.mouse.click(plot['x'] + plot['width']*.55, y)
    bar = page.locator('#floating-draw-toolbar')
    bar.wait_for()
    rect = bar.bounding_box()
    assert rect['x'] >= 0 and rect['x'] + rect['width'] <= width
    assert not rect['y'] < y < rect['y'] + rect['height']
    page.select_option('#sel-obj-width', '3')
    page.select_option('#sel-obj-dash', '5 3')
    assert page.evaluate("loadDrawingsList()[0].width==3 && loadDrawingsList()[0].dash==='5 3'")
    bar.locator('[data-action=lock]').click()
    assert bar.locator('[data-action=delete]').is_disabled()
    bar.locator('[data-action=lock]').click()
    bar.locator('[data-action=duplicate]').click()
    assert page.evaluate("loadDrawingsList().length===2")
    bar.locator('[data-action=delete]').click()
    assert page.evaluate("loadDrawingsList().length===1")
    page.evaluate('undoDrawing()')
    assert page.evaluate("loadDrawingsList().length===2")
    page.evaluate('redoDrawing()')
    assert page.evaluate("loadDrawingsList().length===1")
    page.click('#manage-favorites')
    dialog = page.locator('#favorite-editor')
    dialog.locator('[name=rect]').check()
    dialog.locator('[name=fib]').uncheck()
    dialog.get_by_text('Indicators', exact=True).click()
    dialog.locator('[name=macd]').check()
    dialog.locator('[name=rsi]').uncheck()
    dialog.get_by_text('Apply', exact=True).click()
    page.reload()
    page.wait_for_function("!!currentChartData")
    assert not page.locator('#favorites [data-tool=fib], #favorites [data-indicator=rsi]').count()
    rect_tool = page.locator('#favorites [data-tool=rect]')
    rect_tool.click()
    assert page.evaluate("activeDrawTool==='rect'")
    rect_tool.click()
    macd = page.locator('#favorites [data-indicator=macd]')
    before = macd.get_attribute('aria-pressed')
    macd.click()
    assert macd.get_attribute('aria-pressed') != before
    macd.click()
    page.wait_for_timeout(300)
    assert page.evaluate("rangeStart('2024-03-31',1)==='2024-02-29'")
    page.locator('#date-ranges [data-months="1"]').click()
    page.wait_for_function("mainChart.timeScale().getVisibleLogicalRange().from>0")
    page.locator('#date-ranges').get_by_text('All', exact=True).click()
    page.wait_for_function("mainChart.timeScale().getVisibleLogicalRange().from<1")


URL = os.getenv('GOZI_TEST_URL', 'http://127.0.0.1:8000/')
with sync_playwright() as engine:
    browser = engine.chromium.launch(executable_path='/usr/bin/chromium')
    for width, height in [(390, 844), (1440, 900)]:
        errors = []
        tab = browser.new_page(viewport=dict(width=width, height=height))
        tab.on('pageerror', lambda error: errors.append(error.stack))
        tab.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
        pro = browser.new_page(viewport=tab.viewport_size)
        pro.on('pageerror', lambda error: errors.append(error.stack))
        pro.goto(URL)
        pro.wait_for_function("!!currentChartData")
        graphite_pro(pro, width)
        pro.close()
        tab.goto(URL)
        tab.wait_for_function("currentChartData?.candles?.length>0 && document.querySelector('canvas')!==null")
        graphite(tab,width)
        workspace(tab)
        settings(tab)
        if width > 768:
            migration(tab)
            tools(tab)
            regression(tab)
        commands(tab)
        assert not errors, errors
        print('Passed', width, height)
        tab.close()
