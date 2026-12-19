"""Exercise manual patterns through the actual SVG and drawing archive."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport={'width':1440,'height':900})
    page.set_default_timeout(8000)
    errors=[]
    page.on('pageerror',lambda e: (print(e),errors.append(e)))
    page.goto(os.getenv('GOZI_TEST_URL','http://127.0.0.1:8121/'))
    page.wait_for_function('window.goziShell && !!currentChartData')
    group=page.get_by_role('group',name='Patterns & Harmonics')
    toggle=group.locator('[aria-expanded]')
    toggle.click()
    assert not page.is_visible('#tool-abcd')
    toggle.click()
    tools={'extension':3,'channel':3,'extline':2,'extended':2,'triangle':3,'ellipse':2,'xabcd':5,'abcd':4,'impulse':6,'correction':4,'gann':2,'pitchfork':3,'fibfan':2,'fibtime':2,'fibchannel':3,'cycles':2,'dateRange':2,'priceRange':2}
    for tool,count in tools.items():
        harmonic=tool in ('xabcd','abcd')
        page.click('#tool-'+tool)
        box=page.locator('#drawing-svg').bounding_box()
        for i,fraction in enumerate([.72,.3,.6,.38,.75,.31][:count]):
            page.mouse.click(box['x']+box['width']*(.25+.12*i),box['y']+box['height']*fraction)
        shape=page.locator('#drawing-svg .chosen')
        assert page.locator('#drawing-svg circle').count()==count,page.evaluate('pendingPoint')
        if harmonic:
            assert 'BC/AB' in shape.text_content()
        if tool=='extension':
            assert '161.8%' in shape.text_content()
        if tool=='channel':
            assert shape.locator('polyline').count()==4
        if tool=='ellipse':
            assert shape.locator('ellipse').count()==2
        last=page.locator('#drawing-svg circle').last.bounding_box()
        prior=page.evaluate('drawingAnchors(loadDrawingsList().at(-1)).at(-1).price')
        page.mouse.move(last['x']+5,last['y']+5)
        page.mouse.down()
        page.mouse.move(last['x']+25,last['y']+34,steps=4)
        page.mouse.up()
        assert prior!=page.evaluate('drawingAnchors(loadDrawingsList().at(-1)).at(-1).price')
        page.evaluate('openUniversalDrawingModal()')
        modal=page.locator('#universal-drawing-modal')
        if harmonic: modal.locator('[name=pattern]').select_option(index=1)
        modal.get_by_text('Coordinates',exact=True).click()
        assert modal.locator('input[name=price]').count()==count
        modal.get_by_text('Visibility',exact=True).click()
        modal.locator('[name="1w"]').check()
        modal.get_by_text('Apply',exact=True).click()
        assert not modal.is_visible()
        text=shape.text_content()
        if harmonic: assert ('Gartley' if tool=='xabcd' else 'AB=CD') in text
        page.evaluate('toggleDrawingLock()')
        assert page.evaluate('loadDrawingsList()[0].locked')
        page.evaluate('toggleDrawingLock()')
        page.evaluate('duplicateSelectedDrawing();undoDrawing();redoDrawing()')
        assert page.evaluate('loadDrawingsList().length')==2
        page.evaluate('undoDrawing();zoomChart(120)')
        page.set_viewport_size({'width':1330,'height':880})
        page.wait_for_timeout(350)
        assert page.locator('g[data-object]').text_content()==text
        page.reload()
        page.wait_for_function('window.goziShell && !!currentChartData')
        for tf in ['1w','1m','1d']:
            page.evaluate('tf=>loadHTFChart(currentTicker,tf,0)',tf)
            page.wait_for_timeout(200)
            rendered=page.locator('g[data-object]')
            if tf=='1m':
                assert not rendered.count()
            elif tool!='dateRange' or tf=='1d':
                assert rendered.text_content()==text
        page.evaluate('deleteDrawingById(loadDrawingsList()[0].id)')
        print('Passed',tool)
    assert not errors,errors
    browser.close()
