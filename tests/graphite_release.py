"""Exercise the assembled release in isolated profiles. Synthetic captures only."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

base=os.environ['GOZI_DEMO_URL']
out=Path(os.getenv('GOZI_GRAPHITE_SHOTS','/tmp/graphite-rc'))
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width,height in [(1440,900),(390,844),(1920,1080)]:
        p=browser.new_page(viewport=dict(width=width,height=height),reduced_motion='reduce' if width==390 else 'no-preference')
        p.set_default_timeout(25000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(base)
        p.wait_for_function("window.goziShell && !!currentChartData")
        assert p.evaluate("""()=>screenerData.metadata.scope==='demo'&&[...document.querySelectorAll('script[src],link[rel=stylesheet]')].every(el=>
          new URL(el.src||el.href).searchParams.get('v')===document.querySelector('meta[name=gozi-build]').dataset.sha)""")
        assert p.evaluate("""()=>!['portfolio','risk','trading-journal'].some(k=>document.querySelector('#global-nav a[href="#/'+k+'"]'))&&
          ![...commands.values()].some(c=>/Trading Journal|Portfolio|Risk Management/i.test(c.label))""")
        def shot(name):
            assert p.evaluate('document.body.scrollWidth<=innerWidth')
            if width!=1920:p.screenshot(path=out/f'{name}-{width}.png')
        def visit(path):
            p.evaluate('path=>goziShell.navigate(path)',path)
        if width>=1000:
            p.click('#workspace-rail [data-action=screener]')
            scan=p.locator('.compact-scan')
            scan.locator('.scan-grid tbody tr').first.wait_for()
            for name in ['Filter Builder','Summary','Filter Builder']:
                button=scan.get_by_role('button',name=name,exact=True)
                button.press('Enter')
                assert button.get_attribute('aria-pressed')=='true'
                assert scan.locator('.intel-rail:visible').count()==1
            scan.locator('.scan-grid tbody tr').first.click()
            assert button.get_attribute('aria-pressed')=='true'
            summary=scan.get_by_role('button',name='Summary',exact=True)
            assert summary.get_attribute('aria-pressed')=='false'
            summary.click()
            assert summary.get_attribute('aria-pressed')=='true'
            assert scan.locator('.intel-rail:visible').count()==1
            shot('compact-summary')
        if width==1920:p.evaluate('toggleTheme()')
        visit('financials')
        p.wait_for_selector('.ratio-table')
        shot('financials')
        visit('news')
        p.get_by_text('No archived headlines',exact=False).wait_for()
        for route in ['economic-calendar','dividends','settings']:
            visit(route)
            p.wait_for_function("document.querySelector('#shell-page').innerText.length>25")
            shot(route)
        visit('market/overview')
        p.wait_for_selector('#equity-map')
        scroll=p.evaluate("()=>{const el=document.querySelector('#shell-page');el.scrollTop=225;return el.scrollTop}")
        visit('market/network')
        p.get_by_text('Build network',exact=True).click()
        p.wait_for_selector('.relations svg circle')
        assert 'minimum total distance' in p.inner_text('.relations')
        p.select_option('[aria-label="Network type"]','threshold')
        assert 'Threshold ·' in p.inner_text('.relations')
        p.go_back()
        p.wait_for_selector('#equity-map')
        p.wait_for_function("v=>Math.abs(document.querySelector('#shell-page').scrollTop-v)<4",arg=scroll)
        visit('chart')
        assert p.evaluate("currentTicker==='DEMO'&&document.querySelector('#chart-price-lbl').textContent===document.querySelector('#fs-price').textContent")
        visit('workbench')
        for frame,annual in [('1w',52),('1m',12),('1d',252)]:
            p.select_option('.lab [aria-label=Timeframe]',frame)
            p.get_by_text('Run research',exact=True).click()
            p.get_by_text('annualization '+str(annual)+' periods',exact=False).wait_for()
        shot('workbench')
        assert not errors,errors
        print(width,'passed')
        p.close()
    p=browser.new_page()
    p.route('**/screener_idx.json',lambda r:r.abort())
    p.goto(base)
    p.wait_for_selector('#startup-error')
    p.unroute('**/screener_idx.json')
    p.click('#startup-error button')
    p.wait_for_function('window.goziShell && !!currentChartData')
    assert p.evaluate("screenerData.metadata.scope==='demo'")
    # Temporary synthetic fixtures, installed after all screenshots.
    assert p.evaluate('''()=>{
      const rows={DEMO:{pbv:1000,vol_ratio:1,tx_miliar:0,avg_tx_miliar:0},
        TEST:{pbv:1.25,vol_ratio:0,tx_miliar:0,avg_tx_miliar:1}};
      normalizeSnapshotFields({'1d':{all_data:rows}});
      return rows.DEMO.pbv===null&&rows.DEMO.pbvReview===1000&&rows.TEST.pbv===1.25&&
        rows.DEMO.vol_ratio===null&&rows.TEST.vol_ratio===0;
    }''')
    p.evaluate('''()=>{
      market.getNews=async()=>({articles:[
        {title:'Other only',tickers:['TEST'],source:'fixture',url:'https://example.org/a'},
        {title:'Market bulletin',tickers:[],source:'fixture',url:'https://example.org/b'}]});
      goziShell.navigate('news');
    }''')
    p.get_by_role('link',name='Market bulletin',exact=True).wait_for()
    p.get_by_role('heading',name='Market bulletin',exact=True).wait_for()
    assert 'Other only' not in p.inner_text('#shell-page')
    p.select_option('[aria-label=Instrument]','TEST')
    p.get_by_role('link',name='Other only',exact=True).wait_for()
    p.get_by_role('heading',name='Other only',exact=True).wait_for()
    assert 'Market bulletin' not in p.inner_text('#shell-page')
    browser.close()
