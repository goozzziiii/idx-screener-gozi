"""Synthetic demo only. Verify the report without publishing a user's strategy."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for w,h in [(1440,900),(390,844),(360,800),(1920,1080)]:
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
        p.locator('#bt-report nav').get_by_text('Robustness',exact=True).click()
        assert p.locator('#bt-report nav').evaluate('el=>el.scrollWidth<=el.clientWidth')
        p.click('#bt-validation button')
        panel=p.locator('#bt-validation')
        assert panel.locator('table').count()==2,panel.inner_text()
        assert panel.locator('.wide-report[tabindex="0"]').count()==2
        assert panel.locator('tbody th[scope=row]').first.evaluate("e=>getComputedStyle(e).position==='sticky'")
        assert 'Expanding' in panel.text_content()
        panel.locator('[name=pastBars]').select_option('504')
        panel.locator('button').click()
        assert 'Windows exceed development history' in panel.inner_text()
        panel.locator('[name=pastBars]').select_option('63')
        assert not panel.locator('table').count()
        panel.locator('[name=gap]').select_option('5')
        panel.locator('[name=forwardBars]').select_option('50')
        panel.locator('[name=targetShock]').select_option('0.1')
        panel.locator('button').click()
        assert panel.locator('table').count()==2,panel.inner_text()
        assert 'Rolling' in panel.text_content() and "Train · TP 110%" in panel.text_content(),panel.text_content()
        assert panel.evaluate("box => box.scrollWidth <= box.clientWidth")
        panel.locator('button').click()
        assert panel.locator('table').count()==2
        p.screenshot(path=f'/tmp/v2-forward-{w}.png')
        p.keyboard.press('Escape')
        p.wait_for_selector('#bt-report',state='detached')
        assert not errors,errors
        print('Walk-forward checks passed',w)
        p.close()
