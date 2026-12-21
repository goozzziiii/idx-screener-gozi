"""Test the recovered snapshot on loopback without capturing or exporting quotes."""
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page(viewport=dict(width=1440,height=900))
    p.set_default_timeout(90000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:errors.append(r.url) if not r.url.startswith('http://127.0.0.1:8787/') else None)
    p.goto('http://127.0.0.1:8787/#/market/overview')
    p.wait_for_selector('#sentiment')
    assert p.evaluate("""()=>market.coverage.as_of===market.getSnapshot('IHSG').last_date&&
      document.querySelector('.overview-grid article small').textContent.includes(market.coverage.as_of)""")
    assert p.locator('#equity-map .tiles button').count()==613
    p.locator('#sentiment button').click()
    p.wait_for_selector('.sentiment-track i')
    p.wait_for_selector('.gauge small')
    p.click('#sentiment-research summary')
    p.wait_for_selector('#sentiment-research table')
    p.select_option('[aria-label="Sentiment horizon"]','20')
    assert p.locator('#sentiment-research table').count()==3
    print('sentiment passed')
    p.evaluate("goziShell.navigate('market/rotation')")
    p.select_option('[aria-label=Universe]','theme')
    assert p.locator('[aria-label=Basket] option').count()==31
    for tf in ['1d','1w']:
        p.select_option('[aria-label=Interval]',tf)
        p.get_by_text('Calculate rotation',exact=True).click()
        p.wait_for_selector('.rotation-plot g')
        print(tf,'eligible baskets',p.locator('.rotation-plot g').count())
        p.click(".rotation-research summary")
        p.wait_for_selector(".rotation-research table")
        p.select_option("[aria-label='Forward bars']","20")
        assert p.locator(".rotation-research table").count()==2
    p.get_by_text('Screen members ↗').click()
    p.wait_for_selector('#intelligence')
    p.evaluate("goziShell.navigate('chart');goziShell.navigate('screener')")
    # Chart round-trip retains the selected basket until explicitly cleared.
    p.locator(".criteria button").first.click()
    p.wait_for_function("document.querySelector('#intelligence [role=status]').textContent.includes('613 matches')")
    p.wait_for_selector('.scan-grid tbody tr')
    assert '613 matches' in p.inner_text('#intelligence [role=status]')
    p.get_by_text('Scope & settings').click()
    p.get_by_label('Include stale').check()
    p.wait_for_function("document.querySelector('#intelligence [role=status]').textContent.includes('918 matches')")
    p.get_by_label('Include stale').uncheck()
    p.select_option('[aria-label=Preset]','Harmonics')
    p.get_by_text('Cancel',exact=True).first.click()
    p.wait_for_function("document.querySelector('#intelligence [role=status]').textContent==='Cancelled'")
    assert not errors,errors
