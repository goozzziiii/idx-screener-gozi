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
                if route=='chart':
                    if not old:
                        assert p.evaluate("snapshotFreshness().refreshed===null && snapshotFreshness('2000-01-01').stale")
                        if width<768:
                            assert p.locator('#favorites').evaluate('e=>e.clientWidth>0')
                            p.locator('#chart-shortcuts').press('ArrowRight')
                            p.wait_for_function("document.querySelector('#chart-shortcuts').scrollLeft>0")
                            p.locator('#chart-shortcuts').press('ArrowLeft')
                    p.click('#btn-layout-menu')
                    capture(p,('before-' if old else 'after-')+'layout')
                    p.click('#btn-layout-menu')
                    p.click('#chart-tools-button')
                    capture(p,('before-' if old else 'after-')+'size')
                    p.keyboard.press('Escape')
                if route=='market/overview':
                    p.wait_for_selector('.pro-pulse svg')
                    if not old:
                        assert 'aligned' in p.locator('.pro-mood').inner_text()
                        assert 'annualized' in p.locator('.risk-strip').inner_text()
                        p.locator('.risk-strip summary').click()
                        assert '252' in p.locator('.risk-strip details').inner_text()
                        p.locator('.risk-strip summary').click()
                if route=='screener':
                    p.wait_for_selector('.intel tbody button')
                if width<768:
                    p.eval_on_selector('#shell-page','e=>e.scrollTop=0')
                capture(p,('before-' if old else 'after-')+route.split('/')[-1])
            if old:
                p.close()
                continue
            p.get_by_role('button',name='Symbols',exact=True).first.click()
            p.fill('[aria-label="Find symbol"]','TEST')
            pin=p.get_by_role('button',name='Pin TEST',exact=True).first
            previous=pin.get_attribute('aria-pressed')
            pin.click()
            assert pin.get_attribute('aria-pressed')!=previous
            assert p.input_value('[aria-label="Find symbol"]')=='TEST'
            pin.click()
            p.get_by_role('button',name='Symbols',exact=True).first.click()
            p.select_option('[aria-label=Presentation]','matrix')
            assert 'Page 1 / 1' in p.locator('.matrix-pages').inner_text()
            assert p.locator('.scan-grid tbody td small').count()==6
            p.select_option('[aria-label=Presentation]','table')
            p.locator('.open-factors').click()
            p.wait_for_selector('.factor-scroll tbody tr')
            if width>=1000:p.click('#shell-head button')
            p.wait_for_selector('#toast-banner',state='hidden')
            capture(p,'lab')
            assert p.locator('.factor-scroll tbody tr').count()==2
            assert p.evaluate("document.querySelector('#shell-page').scrollWidth<=document.querySelector('#shell-page').clientWidth+1")
            p.locator('.factor-scroll th button').nth(4).press('Enter')
            assert p.locator('.factor-scroll [aria-sort]').inner_text().startswith('Vol')
            p.locator('.factor-scroll tbody').get_by_text('TEST',exact=True).press('Enter')
            p.select_option('[aria-label="Path metric"]','Drawdown')
            assert 'TEST' in p.locator('.factor-plots .factor-bar').last.inner_text()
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
            p.evaluate("goziShell.navigate('market/network')")
            assert '≥48 shared daily' in p.locator('.relations').inner_text()
            p.select_option('.relations [aria-label=Lookback]','20')
            assert '≥16 shared daily' in p.locator('.relations').inner_text()
            if width<768:
                p.evaluate("goziShell.navigate('workbench')")
                for name,i in [('Results',2),('Setup',1)]:
                    p.locator('.study-jumps').get_by_text(name,exact=True).press('Enter')
                    assert p.locator(f'.lab article:nth-child({i}):focus').count()==1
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
    p.close()
    p=b.new_page(viewport=dict(width=1440,height=900))
    p.set_default_timeout(10000)
    ready(p,base)
    p.evaluate("paneStates[1].ticker='TEST';setChartLayout('2v')")
    p.wait_for_function('!!paneStates[1].data')
    p.evaluate("setActivePane(1);goziShell.navigate('research/factors')")
    p.select_option('[aria-label="Study universe"]','selected')
    p.get_by_role('button',name='Calculate',exact=True).click()
    p.wait_for_selector('.factor-scroll tbody')
    assert p.locator('.factor-scroll tbody button').all_inner_texts()==['TEST']
    p.evaluate("goziShell.navigate('settings');goziShell.navigate('research/factors')")
    assert p.input_value('[aria-label="Study universe"]')=='selected'
    p.close()
    p=b.new_page()
    p.set_default_timeout(10000)
    p.route('**/charts/TEST.json',lambda r:r.fulfill(json={'1d':{'candles':[None]}}))
    ready(p,base+'#/research/factors')
    p.wait_for_selector('.factor-results details')
    assert p.locator('.factor-scroll tbody button').all_inner_texts()==['DEMO']
    p.unroute('**/charts/TEST.json')
    p.get_by_role('button',name='Calculate',exact=True).click()
    p.wait_for_function("document.querySelectorAll('.factor-scroll tbody tr').length===2")
    print('Active pane, restored scope and malformed history recovery passed')
