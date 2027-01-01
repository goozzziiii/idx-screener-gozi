"""Isolated presentation fixtures. No Personal data, no changes to the published universe."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(os.environ.get('GOZI_UAT_SHOTS','/tmp/uat-shots'))
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width,height in [(1440,900),(390,844),(1920,1080)]:
        p = browser.new_page(viewport=dict(width=width,height=height))
        p.set_default_timeout(15000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(os.environ['GOZI_DEMO_URL']+'#/trading-journal')
        p.wait_for_selector('#personal-journal')
        assert p.evaluate("screenerData.metadata.scope==='demo'&&!localResearchMode()")
        assert not p.get_by_text('Record trade',exact=True).count()
        def shot(name):
            assert p.evaluate("document.body.scrollWidth<=innerWidth && screenerData.metadata.scope==='demo'")
            p.screenshot(path=out/f'{name}-{width}.png')
        shot('journal-access')
        p.evaluate("goziShell.navigate('market/network')")
        p.wait_for_selector('.relations svg circle')
        shot('network')
        p.evaluate("goziShell.navigate('screener')")
        p.wait_for_selector('.scan-grid tbody tr')
        p.get_by_role('button',name='Filter Builder',exact=True).click()
        p.select_option('[aria-label=Preset]','Harmonics')
        p.wait_for_selector('.rule-inputs')
        shot('builder')
        p.evaluate("""async()=>{
          const sample=await Intelligence.history('DEMO'),old=Intelligence.history;
          const rows=screenerData['1d'].all_data;
          for(let i=0;i<48;i++){
            const ticker='Z'+String(i).padStart(3,'0');
            rows[ticker]={...rows.DEMO,ticker,sector:'Synthetic group '+(1+i%4),
              change_pct:(i%13)-6,tx_miliar:i+1,market_cap_t:i+1,market_cap_verified:true};
          }
          Intelligence.history=async s=>s.startsWith('Z')?sample:old(s);
          goziShell.navigate('market/overview');
        }""")
        p.wait_for_selector('.sentiment-track i')
        assert p.locator('.part-fill').count()==5
        p.get_by_role('button',name='View details →').click()
        p.locator('#sentiment').scroll_into_view_if_needed()
        shot('gauge-fixture')
        p.evaluate("goziShell.navigate('market/heatmap')")
        p.locator('#equity-map').scroll_into_view_if_needed()
        assert p.locator('#equity-map .tiles button').count()==50
        p.locator('#equity-map .tiles button').first.hover()
        shot('treemap-fixture')
        p.locator('#equity-map [aria-label="Tile size"]').select_option('tx_miliar')
        p.locator('#equity-map [aria-label="Tile size"]').select_option('market_cap_t')
        assert p.locator('#equity-map .tiles button').count()==48
        p.get_by_text('Fullscreen',exact=True).click()
        p.wait_for_function("document.fullscreenElement?.id==='equity-map'")
        p.get_by_text('Exit fullscreen',exact=True).click()
        p.wait_for_function("!document.fullscreenElement")
        p.evaluate("goziShell.navigate('market/rotation')")
        p.get_by_text('Sector Dashboard',exact=True).click()
        p.wait_for_selector('.rrg-panel:visible .market-table td')
        assert 'Synthetic group' in p.locator('.rrg-panel:visible .market-table').first.inner_text()
        p.locator('.rrg-panel:visible [data-picker=Presentation]').click()
        p.locator('.rrg-menu:popover-open [data-value=industry]').click()
        assert p.locator('.rrg-panel:visible .market-table td').count()>=5
        assert not errors,errors
        print('Synthetic UAT passed', width)
        p.close()
    browser.close()
