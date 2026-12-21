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
    p.click('#global-toggle')
    p.click('#global-nav a[href="#/screener"]')
    p.wait_for_selector('#shell-page #intelligence')
    capture('advanced')
    if expected:
        assert p.locator('.criteria').get_by_text('RSI',exact=False).count()
        p.locator('#intelligence').get_by_role('button',name='Filter Builder',exact=True).click()
        p.wait_for_selector('[aria-label=Field]')
        capture('builder')
        for path in ['symbols','watchlist','settings','chart']:
            p.click(f'#global-nav a[href="#/{path}"]')
            capture(path)
        for key in ['watch','all','screener']:
            p.click(f'#workspace-rail [data-action={key}]')
            p.wait_for_selector(f'#screener-drawer[data-panel="{key}"]:visible')
        p.click('#maximize-scan')
        p.wait_for_selector('#shell-page #intelligence')
        assert not errors,errors
    b.close()
