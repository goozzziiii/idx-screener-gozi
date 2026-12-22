"""Public fixture only. No external requests or screenshots of private data."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (1440,360):
        page=browser.new_page(viewport=dict(width=width,height=860))
        page.set_default_timeout(12000)
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(os.environ['GOZI_DEMO_URL']+'#/news')
        page.wait_for_selector('.discovery a')
        assert page.evaluate("screenerData.metadata.scope==='demo'")
        assert page.locator('.discovery a').count()==6
        page.select_option('[aria-label=Instrument]','TEST')
        assert 'TEST' in page.locator('.discovery a').first.get_attribute('href')
        page.evaluate("goziShell.navigate('financials')")
        page.get_by_role('button',name='Growth',exact=True).click()
        assert page.locator('.ratio-table:visible').count()==1
        page.evaluate("goziShell.navigate('workbench')")
        page.select_option('[aria-label="Study type"]','study')
        page.get_by_text('Run research',exact=True).click()
        page.wait_for_selector('.lab figure svg')
        page.select_option('[aria-label="Study type"]','trade')
        page.select_option('.lab [aria-label=Strategy]','bull_crt')
        page.get_by_text('Run research',exact=True).click()
        page.get_by_text('Performance & validation').click()
        for mode in ('Overview','Performance','Methodology','Robustness','Trades'):
            page.locator('#bt-report nav').get_by_text(mode,exact=True).click()
            assert page.locator('#bt-report nav button[aria-pressed=true]').inner_text()==mode
        page.get_by_role('button',name='Fees · Rp').click()
        assert page.locator('#bt-report th[aria-sort=ascending]').count()==1
        assert not errors,errors
        print(width,'passed')
        page.close()
    browser.close()
