"""Synthetic demo only. Verify the report without publishing a user's strategy."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for w,h in [(1440,900),(390,844),(1920,1080)]:
        p=browser.new_page(viewport=dict(width=w,height=h))
        p.set_default_timeout(9000)
        errors=[]
        p.on('pageerror',lambda error:errors.append(str(error)))
        p.goto(os.environ['GOZI_DEMO_URL']+'#/backtest')
        p.wait_for_function("window.goziShell && goziShell.route==='backtest'")
        assert p.evaluate("screenerData.metadata.scope==='demo' && currentTicker==='DEMO'")
        p.click('#backtest-workspace [title="Execution assumptions"]')
        p.select_option('#execution-options select','next')
        p.fill('#execution-options [name=bps]','15')
        p.locator('#execution-options').get_by_text('Apply',exact=True).click()
        p.get_by_text('Run Backtest',exact=True).first.click()
        p.click('#bt-performance')
        p.wait_for_selector('#bt-report')
        assert p.locator('#bt-report svg').count()==2
        assert p.locator('#bt-report dd').count()==24
        assert p.locator('#bt-report .bucket').count()==9
        assert p.evaluate("document.querySelector('#bt-report').scrollWidth<=innerWidth")
        if w!=1920:
            out=Path('docs/screenshots/v1.6')
            out.mkdir(exist_ok=True,parents=True)
            p.screenshot(path=out/f'performance-{w}.png')
        p.click('#bt-validation button')
        assert p.locator('#bt-validation table').count()==2,p.inner_text('#bt-validation')
        assert 'Final test' in p.inner_text('#bt-validation')
        if w==1440:
            p.evaluate('document.querySelector("#bt-report").scrollTop=99999')
            p.screenshot(path=out/'validation.png')
        p.keyboard.press('Escape')
        p.wait_for_selector('#bt-report',state='detached')
        assert not errors,errors
        print('Report passed',w)
        p.close()
