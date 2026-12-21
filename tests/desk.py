"""Graphite chart workspace and shared backtest regression."""
import os
from playwright.sync_api import sync_playwright


def studies(page):
    page.evaluate("setIndicatorActive('macd',true)")
    page.wait_for_timeout(300)
    for n,key in enumerate(('rsi','stoch','macd'),1):
        wrap = page.locator('#pane-'+key+'-wrap')
        page.locator('#resizer-'+str(n)).press('ArrowDown')
        wrap.locator('[aria-expanded=true]').click()
        assert wrap.bounding_box()['height'] <= 30
        wrap.locator('[aria-expanded=false]').click()
        wrap.locator('[title="Settings '+key.upper()+'"]').click()
        assert page.locator('#indicator-modal').is_visible()
        page.keyboard.press('Escape')
    page.evaluate("stochChart.timeScale().setVisibleLogicalRange({from:100,to:145})")
    page.wait_for_function("""[mainChart,rsiChart,macdChart].every(c=>
      Math.abs(c.timeScale().getVisibleLogicalRange().from-100)<1)""")
    page.evaluate("""()=>{
      window.moves=[];
      for(const [name,c] of Object.entries({mainChart,rsiChart,stochChart,macdChart})) {
        const move=c.setCrosshairPosition.bind(c);
        c.setCrosshairPosition=(price,time,series)=>{moves.push([name,time]);move(price,time,series);};
      }
    }""")
    box = page.locator('#rsi-chart-container').bounding_box()
    page.mouse.move(box['x']+box['width']*.55,box['y']+box['height']*.75)
    page.wait_for_function("moves.some(([name])=>name==='mainChart')")
    assert page.evaluate("""['mainChart','stochChart','macdChart'].every(name=>
        moves.some(([id,time])=>id===name && time===moves.at(-1)[1]))""")
    assert page.evaluate("document.querySelector('#status-info').textContent.includes(moves.at(-1)[1])")
    page.evaluate("setIndicatorActive('macd',false)")
    assert not page.locator('#resizer-3').is_visible()


def desk(page,width):
    if width>768:
        page.click('#rail-switch')
        assert not page.locator('#workspace-rail').is_visible()
    for bar in (['chart-shortcuts','mobile-bottom-nav'] if width<768 else ['chart-shortcuts']):
        for visible in [False,True]:
            page.click('#more-toggle')
            page.click('#toggle-'+bar)
            assert page.locator('#'+bar).is_visible()==visible
    page.click('#inspect-toggle')
    assert 'BBCA' in page.inner_text('#instrument')
    if width<768:
        page.click('#instrument button')
    page.click('#tester-toggle')
    page.click('#btn-chart-fullscreen')
    for selector in ['#instrument','#quick-test','#workspace-rail','#chart-shortcuts']:
        assert not page.locator(selector).is_visible(),selector
    page.keyboard.press('Escape')
    assert page.locator('#quick-test').is_visible()
    if width>768:
        assert page.locator('#instrument').is_visible()
        page.click('#instrument button')
        assert not page.locator('#workspace-rail').is_visible()
        page.click('#rail-switch')
    for j,preset in enumerate(['ma_stoch','breakout_rvol','rsi_rebound','ma_stoch']):
        if j==3:
            page.click('#quick-test [title="Execution assumptions"]')
            page.select_option('#execution-options select','next')
            page.fill('#execution-options [name=bps]','15')
            page.locator('#execution-options').get_by_text('Apply',exact=True).click()
            assert page.evaluate("executionPolicy.mode==='next' && executionPolicy.bps===15")
        page.select_option('#quick-preset',preset)
        page.click('#quick-run')
        result = page.locator('#quick-test dd').all_text_contents()
        assert len(result)==5, page.inner_text('#quick-test')
        page.evaluate("document.querySelector('#bt-kpi-trades').textContent=''")
        page.locator('#quick-test').get_by_text('Full',exact=True).click()
        page.wait_for_function("document.querySelector('#bt-kpi-trades').textContent!==''")
        assert result==page.evaluate("""['trades','winrate','netrp','pf','dd'].map(key=>
          document.getElementById('bt-kpi-'+key).textContent)""")
        page.evaluate('closeBacktestStudio()')
    page.evaluate("toggleReplayMode()")
    assert page.locator('#quick-test dd').count()==0
    page.click('#quick-run')
    assert page.evaluate("document.querySelector('#quick-test small').textContent.includes(currentChartData.candles.at(-1).time)")
    page.evaluate('exitReplayMode()')
    page.evaluate("loadHTFChart('TLKM','1w',0)")
    assert not page.locator('#quick-test dd').count()
    assert 'TLKM' in page.inner_text('#quick-test')
    page.reload()
    page.wait_for_function("!!currentChartData && !switching")
    assert page.locator('#quick-test').is_visible()
    assert page.evaluate("""futureViews.size===6 && [...futureViews.keys()].every(k=>
      analyticsRoute('#/'+k).available===['market/correlations','market/network','workbench'].includes(k))""")
    page.evaluate("location.hash='/market/network'")
    page.wait_for_selector('.relations')
    page.evaluate("location.hash='/portfolio'")
    page.wait_for_selector('#planned-view')
    assert 'Portfolio' in page.inner_text('#planned-view')
    page.click('#planned-view button')


with sync_playwright() as engine:
    browser=engine.chromium.launch(executable_path='/usr/bin/chromium')
    for width,height in [(1440,900),(390,844),(1920,1080)]:
        errors=[]
        tab=browser.new_page(viewport=dict(width=width,height=height))
        tab.set_default_timeout(6500)
        tab.on('pageerror',lambda e:errors.append(e.stack))
        tab.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        tab.goto(os.getenv('GOZI_TEST_URL','http://127.0.0.1:8000/'))
        tab.wait_for_function('!!currentChartData && !switching')
        studies(tab)
        desk(tab,width)
        assert not errors,errors
        print('Desk passed',width)
        tab.close()
