import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for w,h in [(1440,900),(390,844),(1920,1080)]:
        p=browser.new_page(viewport=dict(width=w,height=h))
        p.set_default_timeout(7000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(os.environ['GOZI_DEMO_URL']+'#/market/correlations')
        p.wait_for_selector('.relations')
        assert p.evaluate("screenerData.metadata.scope==='demo'")
        p.get_by_text('Calculate matrix',exact=True).click()
        p.wait_for_selector('.relations canvas')
        assert p.locator('.relations table td').count()==9
        assert not p.get_by_text('Export matrix CSV').count()
        p.locator('.relations td button').nth(2).click()
        assert p.evaluate('document.body.scrollWidth<=innerWidth')
        if w!=1920:
            path=Path('docs/screenshots/v1.6')
            path.mkdir(parents=True,exist_ok=True)
            p.screenshot(path=path/f'correlations-{w}.png')
        p.locator('.relations [aria-label=Correlation]').select_option('spearman')
        p.locator('.relations [aria-label=Timeframe]').select_option('1w')
        p.get_by_text('Calculate matrix',exact=True).click()
        p.wait_for_selector('.relations canvas')
        p.evaluate("goziShell.navigate('market/network')")
        p.get_by_text('Build network',exact=True).click()
        p.wait_for_selector('.relations svg circle')
        assert p.locator('.relations svg line').count()==2
        p.locator('.relations svg circle').first.press('Enter')
        p.locator('.relations [aria-label="Network type"]').select_option('threshold')
        assert p.locator('.relations canvas').count()==1
        if w!=1920:
            p.screenshot(path=path/f'network-{w}.png')
        assert not errors,errors
        print(w,'passed')
        p.close()
