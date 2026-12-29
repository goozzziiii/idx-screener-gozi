"""Browser journeys and optional screenshot evidence, restricted to synthetic assemblies."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

base=os.environ['GOZI_DEMO_URL']
out=Path(os.getenv('GOZI_V2_SHOTS','/tmp/gozi-v2'))
out.mkdir(parents=True,exist_ok=True)
before=os.getenv('GOZI_BASE_URL')

def ready(p,url):
    p.goto(url)
    p.wait_for_function("window.goziShell && currentChartData && !switching")
    assert p.evaluate("screenerData.metadata.scope==='demo' && currentTicker==='DEMO' && !!document.querySelector('meta[name=gozi-demo]')")

def capture(p,name):
    p.wait_for_timeout(230)
    assert p.evaluate("screenerData.metadata.scope==='demo' && document.body.scrollWidth<=innerWidth")
    p.screenshot(path=out/(name+'-'+str(p.viewport_size['width'])+'.png'))

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width,height in [(1440,900),(1920,1080),(390,844),(360,800)]:
        viewport=dict(width=width,height=height)
        for old in ([True,False] if before else [False]):
            errors=[]
            p=b.new_page(viewport=viewport,reduced_motion='reduce')
            p.set_default_timeout(8000)
            p.on('pageerror',lambda e:errors.append(str(e)))
            ready(p,before if old else base)
            for route in ['chart','market/overview','research','screener']:
                p.evaluate("path=>goziShell.navigate(path)",route)
                if route=='market/overview':
                    p.wait_for_selector('.pro-pulse svg')
                    if not old:
                        assert 'annualized' in p.locator('.risk-strip').inner_text()
                        p.locator('.risk-strip summary').click()
                        assert '252' in p.locator('.risk-strip details').inner_text()
                        p.locator('.risk-strip summary').click()
                if route=='screener':
                    p.wait_for_selector('.intel tbody button')
                capture(p,('before-' if old else 'after-')+route.split('/')[-1])
            if old:
                p.close()
                continue
            p.locator('.open-factors').click()
            p.wait_for_selector('.factor-scroll tbody tr')
            if width>=1000:p.click('#shell-head button')
            capture(p,'lab')
            assert p.locator('.factor-scroll tbody tr').count()==2
            assert p.evaluate("document.querySelector('#shell-page').scrollWidth<=document.querySelector('#shell-page').clientWidth+1")
            p.locator('.factor-scroll th button').nth(4).press('Enter')
            assert p.locator('.factor-scroll [aria-sort]').inner_text().startswith('Vol')
            p.locator('.factor-scroll tbody').get_by_text('TEST',exact=True).press('Enter')
            p.select_option('[aria-label="Path metric"]','Drawdown')
            assert 'TEST' in p.locator('.factor-plots output').first.inner_text()
            p.select_option('[aria-label="Return window"]','126')
            p.get_by_role('button',name='Calculate',exact=True).click()
            p.wait_for_selector('.factor-scroll tbody tr')
            p.select_option('[aria-label="Path metric"]','Vol')
            if width>=1000:
                p.locator('.desk-theme').click()
                capture(p,'light')
                p.locator('.desk-theme').click()
            p.fill('[aria-label="Find ticker"]','NOPE')
            assert p.get_by_text('Screen results',exact=True).is_disabled()
            p.fill('[aria-label="Find ticker"]','test')
            p.get_by_text('Screen results',exact=True).click()
            p.wait_for_function("goziShell.route==='screener' && document.querySelectorAll('.scan-grid tbody tr').length===1")
            assert p.locator('.scan-grid tbody button').first.inner_text()=='TEST'
            p.go_back()
            p.wait_for_selector('.factor-scroll tbody')
            assert p.input_value('[aria-label="Return window"]')=='126'
            p.locator('.factor-results .factor-bar button').first.click()
            p.wait_for_function("goziShell.route==='chart' && currentTicker==='TEST'")
            assert not errors,errors
            p.close()
            print('Synthetic v2 journey passed',width)
    p=b.new_page()
    p.route('**/charts/TEST.json',lambda r:r.fulfill(status=503))
    ready(p,base+'#/research/factors')
    p.wait_for_selector('.factor-results details')
    assert 'History unavailable' in p.locator('.factor-results details').text_content()
    p.unroute('**/charts/TEST.json')
    p.get_by_text('Calculate',exact=True).first.click()
    p.wait_for_function("document.querySelectorAll('.factor-scroll tbody tr').length===2")
    print('Isolated failure and retry passed')
