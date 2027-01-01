import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in [1440,390]:
        p=b.new_page(viewport=dict(width=width,height=844))
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(9000)
        p.goto(os.environ['GOZI_DEMO_URL']+'#/workbench')
        p.select_option('[aria-label="Study type"]','calendar')
        p.locator('.lab input[type=text]').first.fill('DEMO,TEST')
        p.get_by_text('Run research').click()
        p.wait_for_selector('.lab details')
        assert p.locator('.lab details').count()==3
        p.locator('.lab details summary').first.click()
        assert '95% Wilson range' in p.locator('.lab details').first.inner_text()
        p.evaluate("goziShell.navigate('market/overview')")
        p.get_by_role('button', name='View details →').click()
        p.wait_for_selector('#annual-range table')
        assert p.locator('#annual-range tr').count()==3
        assert not errors,errors
        print('Calendar passed',width)
        p.close()
