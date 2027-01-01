"""Rotation interaction checks on an isolated mock profile, never on an actual feed."""
import os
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

    def tab(name):
        button = page.locator('.rotation-tabs:visible').get_by_role('button', name=name, exact=True)
        button.click()
        ready()
        assert button.get_attribute('aria-pressed') == 'true'

    ready()
    assert page.locator('#rotation-matrix tbody tr').count() == 1
    reads = page.evaluate('rotationReads')
    tab('Stock')
    assert page.locator('[aria-label="Stock sector"]').input_value() == 'Fixture'
    assert page.locator('#rotation-matrix tbody tr').count() == 2
    assert page.locator('.rotation-plot g[data-name=DEMO] path').count() == 7
    page.select_option('[aria-label="Stock benchmark"]', 'ihsg')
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
    assert page.locator('[aria-label=Universe]').input_value() == 'theme'
    assert page.evaluate('rotationReads') == reads
    page.get_by_role('button', name='Leading', exact=True).click()
    assert page.locator('#rotation-matrix tbody .rrg-badge').evaluate_all(
        "badges=>badges.every(b=>b.title==='LEADING')")
    page.set_viewport_size(dict(width=390, height=844))
    tab('Sector')
    assert page.evaluate("document.querySelector('#shell-page').scrollWidth<=innerWidth")
    page.get_by_text('Daily members', exact=False).click()
    page.wait_for_selector('.rrg-more details[open] tbody tr')
    assert page.locator('.rrg-more details[open] tbody tr').count() == 2
    assert not errors, errors
    print('Rotation views, coverage gaps, cache, inspection, filters, replay and mobile navigation passed')
