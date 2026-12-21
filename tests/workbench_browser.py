"""Only screenshot synthetic sessions. Private mode explicitly requires loopback."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (1440,390,1920):
        p=b.new_page(viewport=dict(width=width,height={1440:900,390:844,1920:1080}[width]))
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(9000)
        p.goto(os.environ['GOZI_DEMO_URL']+'#/workbench')
        p.wait_for_selector('.lab')
        assert p.evaluate("screenerData.metadata.scope==='demo'")
        p.get_by_text('Run research').click()
        p.wait_for_selector('.lab table')
        assert p.evaluate("document.body.scrollWidth<=innerWidth")
        out=Path('docs/screenshots/v1.6')
        out.mkdir(parents=True,exist_ok=True)
        if width!=1920:
            p.screenshot(path=out/f'workbench-{width}.png')
        p.get_by_text('Performance & validation').click()
        p.click('#bt-validation button')
        assert p.locator('#bt-validation table').count()==2
        assert not errors,errors
        p.close()
        print('Synthetic',width)
    if os.getenv('GOZI_PERSONAL_PORT'):
        p=b.new_page()
        p.set_default_timeout(60000)
        base='http://127.0.0.1:'+str(int(os.environ['GOZI_PERSONAL_PORT']))
        p.goto(base+'/#/workbench')
        p.wait_for_selector('.lab')
        assert p.evaluate("screenerData.metadata.scope==='personal'")
        assert p.request.post(base+'/study',data={}).status==403
        assert p.request.post(base+'/study',data={},headers={'Origin':'https://invalid.example','X-Gozi-Study':'1'}).status==403
        assert p.request.get(base+'/research.sqlite3').status==404
        p.locator('.lab [aria-label=Universe]').select_option('all')
        p.get_by_text('Run research').click()
        p.wait_for_function("document.querySelector('.lab [role=status]').textContent!=='Running…'")
        print(p.inner_text('.lab [role=status]'))
        assert p.locator('.lab table').count()==3
        with p.expect_download() as export:
            p.get_by_text('Export local JSON').click()
        import json
        result=json.loads(export.value.path().read_text())
        export.value.delete()
        assert result['report']['horizons']['20']['n']==6352
        print('Private study and export passed')
    b.close()
