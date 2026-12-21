import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for w in (1440,390):
        p=b.new_page(viewport=dict(width=w,height=844))
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.set_default_timeout(9000)
        p.goto(os.environ['GOZI_DEMO_URL']+'#/screener')
        p.wait_for_selector('.scan-grid tbody tr')
        assert p.evaluate("screenerData.metadata.scope==='demo'")
        p.wait_for_timeout(400)
        calls=[]
        p.on('request',lambda req:calls.append(req.url))
        for mode in ['rank','heat','hist','scatter','matrix','sector','industry','table']:
            p.select_option('[aria-label=Presentation]',mode)
            if mode=='rank':
                p.select_option('[aria-label="Metric X"]','atrPct')
                assert p.locator('.metric-tiles button').count()
                p.select_option('[aria-label="Metric X"]','change_pct')
            if mode=='scatter':
                assert p.locator('.scan-grid canvas').count()==1
        assert not calls,calls
        assert not errors,errors
        print('Views passed',w)
        p.close()
