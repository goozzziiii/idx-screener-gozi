"""Browser acceptance on a public synthetic deployment only. Never capture Personal."""
import os
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

base=os.environ['GOZI_DEMO_URL']
expected=os.getenv('GOZI_EXPECT_SHA')
out=Path('captures')
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'))
    p=b.new_page(viewport=dict(width=1440,height=900))
    errors=[]
    p.on('pageerror',lambda error:errors.append(str(error)))
    p.set_default_timeout(15000)
    p.goto(base)
    p.wait_for_function("window.goziShell && !!currentChartData")
    assert p.evaluate("screenerData.metadata.scope==='demo' && currentTicker==='DEMO'")
    def capture(name):
        p.wait_for_timeout(400)
        print(name,p.locator('#global-nav a[href="#/screener"]').inner_text(),p.evaluate('goziShell.route'))
        p.screenshot(path=out/(name+'.png'))
    p.click('#workspace-rail [data-action=screener]')
    if expected:
        assert p.locator('#build-id').get_attribute('data-sha')==expected
        assert p.is_visible('#build-id')
        print('DEPLOYED',p.locator('#build-id').inner_text(),expected)
        p.wait_for_selector('.compact-scan .scan-grid tbody tr')
        assert not p.is_visible('#tab-all')
        p.select_option('.compact-scan [aria-label=Preset]','Momentum')
        p.wait_for_selector('.criteria button')
    else:
        print('Legacy tabs visible',p.is_visible('#tab-screener'),p.is_visible('#tab-all'))
    capture('compact')
    if not p.is_visible('#global-nav'):p.click('#global-toggle')
    p.click('#global-nav a[href="#/screener"]')
    p.wait_for_selector('#shell-page #intelligence')
    capture('advanced')
    if expected:
        assert p.locator('.criteria').get_by_text('RSI',exact=False).count()
        p.locator('#intelligence').get_by_role('button',name='Filter Builder',exact=True).click()
        p.wait_for_selector('[aria-label=Field]')
        capture('builder')
        for path in ['market/heatmap','settings','chart']:
            p.click(f'#global-nav a[href="#/{path}"]')
            capture(path)
        for key in ['watch','all','screener']:
            p.click(f'#workspace-rail [data-action={key}]')
            p.wait_for_selector(f'#screener-drawer[data-panel="{key}"]:visible')
            capture('dock-'+key)
        p.click('#maximize-scan')
        p.wait_for_selector('#shell-page #intelligence')
        p.locator('.scan-views [aria-label=Presentation]').select_option('heat')
        p.wait_for_selector('.metric-tiles button')
        capture('heat')
        def visit(path):
            p.click(f'#global-nav a[href="#/{path}"]')
        visit('market/correlations')
        p.wait_for_selector('.relations canvas')
        capture('correlations')
        visit('market/network')
        p.wait_for_selector('.relations svg circle')
        capture('network')
        visit('workbench')
        p.get_by_text('Run research',exact=True).click()
        p.wait_for_selector('.lab table')
        capture('workbench')
        p.get_by_text('Performance & validation',exact=True).click()
        p.wait_for_selector('#bt-report')
        capture('performance')
        p.click('#bt-validation button')
        assert p.locator('#bt-validation table').count()==2
        p.evaluate("document.querySelector('#bt-report').scrollTop=99999")
        capture('validation')
        p.keyboard.press('Escape')
        for hidden in ['trading-journal','portfolio','risk','economic-calendar','dividends','symbols','watchlist','backtest']:
            assert not p.locator(f'#global-nav a[href="#/{hidden}"]').count()
        assert not p.get_by_text('Record trade',exact=True).count()
        visit('market/overview')
        p.wait_for_selector('.sentiment-track')
        capture('overview')
        p.locator('#equity-map').scroll_into_view_if_needed()
        p.locator('#equity-map .tiles button').first.hover()
        capture('treemap')
        visit('market/rotation')
        p.wait_for_selector('.rotation-plot')
        capture('rotation')
        visit('workbench')
        p.select_option('[aria-label="Study type"]','study')
        p.select_option('[aria-label="Event or saved rules"]','bullCRT')
        p.locator('.lab input[type=text]').first.fill('DEMO,TEST')
        p.get_by_text('Run research',exact=True).click()
        p.get_by_text('15 eligible events',exact=False).wait_for()
        assert 'interval withheld' in p.inner_text('.lab')
        capture('public-crt')
        p.select_option('[aria-label="Study type"]','trade')
        p.select_option('.lab [aria-label="Strategy"]','bull_crt')
        p.locator('.lab input[type=text]').first.fill('DEMO')
        p.get_by_text('Run research',exact=True).click()
        p.get_by_text('Strategy win rate 50.00%',exact=False).wait_for()
        capture('crt-strategy')
        assert not errors,errors
    b.close()
