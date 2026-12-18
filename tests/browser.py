"""Run against a local static server with Chromium and Python Playwright."""
from playwright.sync_api import sync_playwright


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
    assert page.evaluate("preferences.read('width') > 320 && preferences.read('width') < 540")
    page.evaluate("setChartLayout('2v')")
    page.reload()
    page.wait_for_function("currentLayoutMode==='2v' && !!paneStates[1].data")
    assert page.evaluate('!isDark && loadDrawingsList().length===1')


with sync_playwright() as engine:
    browser = engine.chromium.launch(executable_path='/usr/bin/chromium')
    for width, height in [(390, 844), (1440, 900)]:
        errors = []
        tab = browser.new_page(viewport=dict(width=width, height=height))
        tab.on('pageerror', lambda error: errors.append(str(error)))
        tab.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
        tab.goto('http://127.0.0.1:8000/')
        tab.wait_for_function("currentChartData?.candles?.length>0 && document.querySelector('canvas')!==null")
        settings(tab)
        if width > 768:
            regression(tab)
        commands(tab)
        assert not errors, errors
        print('Passed', width, height)
        tab.close()
