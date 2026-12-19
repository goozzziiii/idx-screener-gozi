"""Synthetic release captures. The public demo scope is mandatory."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

out=Path('docs/screenshots/v1.4.1')
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport=dict(width=1440,height=900))
    page.set_default_timeout(8000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(os.getenv('GOZI_DEMO_URL','http://127.0.0.1:8137/'))
    def ready():
        page.wait_for_function("window.goziShell && !!currentChartData")
        assert page.evaluate("screenerData.metadata.scope==='demo' && currentTicker==='DEMO'")
    ready()
    page.evaluate("""()=>{
      for(const k of activeLayers())setIndicatorActive(k,false);
      for(const k of ['kde','fibCluster']){
        setIndicatorActive(k,true);
        openIndSettingsModal(k);
        saveIndSettingsModal();
      }
      zoomChart(140);
    }""")
    page.wait_for_function("['KDE ','Fib ×'].every(s=>document.getElementById('auto-drawing-svg').textContent.includes(s))")
    page.wait_for_timeout(300)
    page.screenshot(path=out/'levels.png')
    page.evaluate("setIndicatorActive('kde',false);setIndicatorActive('fibCluster',false)")
    for key,x,start,end in [('gann',.1,.75,.46),('rr',.32,.62,.35),('short',.61,.39,.71)]:
        page.click('#tool-'+key)
        box=page.locator('#drawing-svg').bounding_box()
        for dx,y in [(0,start),(.19,end)]:
            page.mouse.click(box['x']+box['width']*(x+dx),box['y']+box['height']*y)
        if key=='gann':
            continue
        item=page.evaluate('loadDrawingsList().at(-1)')
        direction=1 if key=='rr' else -1
        risk=direction*(item['entryPrice']-item['slPrice'])
        reward=direction*(item['tpPrice']-item['entryPrice'])
        assert risk>0 and reward>0
        assert f'1:{reward/risk:.2f}' in page.locator('#drawing-svg .chosen').text_content()
        page.evaluate('openUniversalDrawingModal()')
        page.locator('#universal-drawing-modal').get_by_text('Apply',exact=True).click()
        page.evaluate('undoDrawing();redoDrawing()')
        assert page.evaluate('loadDrawingsList().at(-1).side')==item['side']
    page.reload()
    ready()
    page.wait_for_function("document.querySelectorAll('#drawing-svg g[data-object]').length===3")
    assert 'SHORT' in page.inner_text('body') or 'SHORT' in page.locator('#drawing-svg').text_content()
    page.screenshot(path=out/'positions.png')
    page.evaluate('configureExecution()')
    page.select_option('#execution-options select','next')
    page.screenshot(path=out/'execution.png')
    assert not errors,errors
    browser.close()
