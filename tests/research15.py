"""Local-only browser checks. Screenshots require the synthetic demo."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in [1440,390]:
        p=b.new_page(viewport=dict(width=width,height=900 if width>400 else 844))
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(12000)
        p.goto(os.getenv('GOZI_DEMO_URL','http://127.0.0.1:8139/')+'#/screener')
        p.wait_for_selector('.scan-grid tbody tr')
        def shot(name):
            p.wait_for_timeout(250)
            assert p.evaluate('screenerData.metadata.scope==="demo" && document.body.scrollWidth<=innerWidth')
            if width==1440 or name=='screener':
                p.screenshot(path=f'docs/screenshots/v1.5/{name}-{width}.png')
        def click(name):
            p.locator('#intelligence').get_by_role('button',name=name,exact=True).first.click()
        shot('screener')
        click('Symbols')
        click('Watchlist')
        shot('lists')
        click('Symbols')
        click('Watchlist')
        click('Filter Builder')
        p.select_option('[aria-label=Preset]','Momentum')
        p.locator('[aria-label="Value or low,high"]').fill('0')
        click('Run scan')
        p.wait_for_function("document.querySelector('#intelligence [role=status]').textContent.startsWith('2 matches')")
        shot('builder')
        p.once('dialog',lambda d:d.accept('My scan'))
        click('Save preset')
        p.reload()
        p.wait_for_selector('[aria-label=Field]')
        assert p.locator('[aria-label=Field]').input_value()=='rsi'
        assert 'My scan' in p.locator('[aria-label=Preset]').inner_text()
        click('Filter Builder')
        p.locator('.scan-grid button').filter(has_text='TEST').first.click()
        click('Open chart ↗')
        p.wait_for_function("goziShell.route==='chart'&&currentTicker==='TEST'")
        p.evaluate("switchScreenerTab('screener')")
        shot('compact')
        assert not errors,errors
        p.close()
