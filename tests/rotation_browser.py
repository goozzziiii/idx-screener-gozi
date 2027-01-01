"""Rotation interaction checks on an isolated mock profile, never on an actual feed."""
import os
import ast
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport=dict(width=1366, height=768))
    page.set_default_timeout(12000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(os.environ['GOZI_DEMO_URL'] + '#/chart')
    page.wait_for_function('window.goziShell && currentChartData && !switching')
    assert page.evaluate("screenerData.metadata.scope==='demo'")
    page.evaluate("""()=>{
      Object.assign(market.getSnapshot('DEMO'),{sector:'Fixture',industry:'Banks - Regional',tx_miliar:10});
      Object.assign(market.getSnapshot('TEST'),{sector:'Fixture',industry:'Software',tx_miliar:1});
      const history=Intelligence.history;window.rotationReads=0;
      Intelligence.history=async s=>{
        if(s!=='IHSG')window.rotationReads++;
        const source=await history(s);
        if(s!=='DEMO')return source;
        const copy=structuredClone(source);
        copy['1d'].candles.splice(-3,1);
        return copy;
      };
      goziShell.navigate('market/rotation');
    }""")

    def ready():
        page.wait_for_function("document.querySelector('.rrg-status')?.textContent.includes(' eligible · ')")

    def choose(label, value):
        page.locator(f'button[data-picker="{label}"]').click()
        page.locator(f'.rrg-menu:popover-open [data-value="{value}"]').click()

    def tab(name):
        button = page.locator('.rotation-tabs:visible').get_by_role('button', name=name, exact=True)
        button.click()
        ready()
        assert button.get_attribute('aria-pressed') == 'true'

    ready()
    assert page.locator('#rotation-matrix tbody tr').count() == 1
    reads = page.evaluate('rotationReads')
    tab('Stock')
    assert page.locator('[data-picker="Stock group"]').inner_text() == 'Fixture'
    assert page.locator('#rotation-matrix tbody tr').count() == 2
    assert page.locator('.rotation-plot g[data-name=DEMO] path').count() == 7
    choose('Stock benchmark', 'ihsg')
    ready()
    page.locator('.rotation-plot g[data-name=TEST]').focus()
    assert 'TEST' in page.locator('.rrg-surface output').inner_text()
    page.keyboard.press('Enter')
    assert page.locator('.rrg-inspect h3').inner_text() == 'TEST'
    page.get_by_label('Show TEST', exact=True).uncheck()
    assert page.locator('.rotation-plot g').count() == 1
    page.get_by_label('Show TEST', exact=True).check()
    page.locator('.rrg-play').click()
    page.wait_for_selector('.rrg-controls time')
    assert 'Historical frame' in page.locator('.rrg-inspect').inner_text()
    assert not page.locator('.rrg-preview').count()
    page.locator('.rrg-play').click()
    page.get_by_role('button', name='Latest', exact=True).click()
    assert page.locator('.rrg-preview').is_visible()
    tab('Liquidity')
    assert page.locator('#rotation-matrix tbody tr').count() == 2
    assert 'Rp bn' in page.locator('.rrg-status').inner_text()
    tab('Thematic')
    assert page.locator('[data-picker=Universe]').inner_text() == 'Industry Themes'
    assert page.evaluate('rotationReads') == reads
    page.get_by_role('button', name='Leading', exact=True).click()
    assert page.locator('#rotation-matrix tbody .rrg-badge').evaluate_all(
        "badges=>badges.every(b=>b.title==='LEADING')")
    page.set_viewport_size(dict(width=390, height=844))
    tab('Sector')
    assert page.evaluate("document.querySelector('#shell-page').scrollWidth<=innerWidth")
    assert page.locator('.rrg-panel:visible tbody tr').count() == 2
    for panel, selector in [('Quadrant Transitions','.rotation-research'),('Sector Dashboard','.scan-views'),
                            ('Members','.rrg-panel:visible tbody tr')]:
        page.get_by_role('button',name=panel,exact=True).click()
        page.wait_for_selector(selector)
        assert page.locator('.rrg-panel:visible').count() == 1
    assert not errors, errors
    # Compare the UI catalog with Universe Master without reading a private review.
    source = Path(__file__).resolve().parents[1] / 'backend/gozi/membership.py'
    known = next(ast.literal_eval(n.value) for n in ast.parse(source.read_text()).body
                 if isinstance(n, ast.Assign) and n.targets[0].id == 'KNOWN')
    for name in ('Liquidity','Thematic'):
        tab(name)
        page.locator('[data-picker=Universe]').click()
        menu = page.locator('.rrg-menu:popover-open')
        assert menu.evaluate('e=>e.getBoundingClientRect().right<=innerWidth')
        codes = menu.locator('[data-value^="index/"]:disabled').evaluate_all(
            "items=>items.map(i=>i.dataset.value.slice(6))")
        assert set(codes)=={key for key, family in known.items() if (family=='broad')==(name=='Liquidity')}
        page.keyboard.press('Escape')

    # The caps apply to chart trails only. Preserve a full momentum ranking.
    page.evaluate('''async()=>{
      goziShell.navigate('chart');
      const rows=screenerData['1d'].all_data,prior=Intelligence.history;
      const sample=await prior('TEST');
      for(let i=0;i<24;i++){
        const ticker='Z'+String(i).padStart(3,'0');
        rows[ticker]={...rows.TEST,ticker};
      }
      Intelligence.history=s=>s.startsWith('Z')?sample:prior(s);
      goziShell.navigate('market/rotation');
    }''')
    tab('Stock')
    choose('Stock group','industry/Software')
    ready()
    assert page.locator('[data-picker="Stock benchmark"]').inner_text()=='vs IHSG'
    for value, count in [('10',10),('20',20),('all',25),('10',10)]:
        choose('Show trails', value)
        assert page.locator('.rotation-plot g').count()==count
        assert page.locator('#rotation-matrix tbody tr').count()==25
    choose('Stock','Z023')
    assert page.locator('.rotation-plot g[data-name=Z023]').count()==1
    assert page.locator('.rotation-plot g').count()==10
    assert not errors, errors
    print('Rotation views, cache, inspection, replay, mobile pickers, catalog and chart caps passed')
