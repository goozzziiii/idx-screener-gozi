"""UI-only synthetic memberships. Never run these captures on an archive."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in [1440,390]:
        p=b.new_page(viewport=dict(width=width,height=900 if width>400 else 844))
        p.set_default_timeout(12000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(os.getenv('GOZI_DEMO_URL','http://127.0.0.1:8139/')+'#/market/overview')
        p.wait_for_selector('#sentiment')
        assert p.evaluate("screenerData.metadata.scope==='demo'")
        def shot(name):
            p.wait_for_timeout(300)
            assert p.evaluate('document.body.scrollWidth<=innerWidth')
            if width==1440 or name=='rotation':
                p.screenshot(path=f'docs/screenshots/v1.5/{name}-{width}.png')
        p.locator('#sentiment button').click()
        p.wait_for_selector('.sentiment-track')
        assert not p.locator('.sentiment-track i').count()
        shot('overview')
        p.evaluate("""()=>{
          Object.assign(market.getSnapshot('DEMO'),{sector:'Demo A',industry:'Software - Infrastructure'});
          Object.assign(market.getSnapshot('TEST'),{sector:'Demo B',industry:'Thermal Coal'});
          MarketDesk.jump('market/rotation','sector');
        }""")
        p.wait_for_selector('[aria-label=Universe]')
        p.evaluate("""document.querySelector('.session-line small').textContent='Synthetic demonstration · test membership only'""")
        for mode,name in [('sector','rotation'),('theme','themes')]:
            p.select_option('[aria-label=Universe]',mode)
            p.get_by_text('Calculate rotation',exact=True).click()
            p.wait_for_selector('.rotation-plot g')
            shot(name)
        p.get_by_text('Manage personal baskets').click()
        p.get_by_placeholder('Basket name').fill('Demo')
        p.get_by_placeholder('Symbols separated by commas').fill('TEST,DEMO')
        p.get_by_text('Save basket').click()
        assert p.locator('[aria-label=Universe]').input_value()=='custom'
        p.get_by_text('Screen members ↗').click()
        p.wait_for_selector('.scan-grid tbody tr')
        assert '2 matches' in p.inner_text('#intelligence [role=status]')
        p.select_option('[aria-label=Preset]','Sector leadership')
        p.wait_for_function('document.querySelector("#intelligence [role=status]").textContent.includes("unavailable")')
        for path in ['dividends','news']:
            p.evaluate('s=>goziShell.navigate(s)',path)
            shot(path)
        p.evaluate("commands.get('HEAT').execute()")
        p.wait_for_selector('#equity-map .tiles button')
        p.locator('#equity-map .tiles button').first.click()
        p.wait_for_function("goziShell.route==='chart'")
        assert not errors,errors
