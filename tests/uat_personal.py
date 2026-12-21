"""Pinned archive regression. No screenshots or exports from Personal."""
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    p = browser.new_page()
    p.set_default_timeout(90000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto('http://127.0.0.1:8787/#/market/network')
    p.wait_for_selector('.relations')
    assert p.evaluate("localResearchMode() && market.getSnapshot('IHSG').last_date==='2026-12-18'")
    build = p.get_by_text('Build network', exact=True)
    build.click()
    p.wait_for_selector('.relations svg circle')
    assert '8 / 8 eligible' in p.inner_text('.relations')
    p.get_by_text('Choose instruments & baskets').click()
    p.locator('.relations details').first.get_by_text('ABBA', exact=True).click()
    build.click()
    p.wait_for_selector('.relations svg circle')
    assert 'ABBA · 59 / 60 · constant returns' in p.inner_text('.relations')
    p.get_by_text('Rebuild with eligible assets').click()
    p.wait_for_selector('.relations svg circle')
    assert '8 / 8 eligible' in p.inner_text('.relations')
    p.locator('.relations').get_by_text('Clear', exact=True).click()
    build.click()
    assert 'Select at least two' in p.inner_text('.relations')
    p.evaluate("goziShell.navigate('screener')")
    p.select_option('[aria-label=Preset]', 'Harmonics')
    p.wait_for_function("""()=>document.querySelector('.scan-grid tbody tr') &&
        document.querySelector('#intelligence [role=status]').textContent.startsWith('613 matches')""")
    assert 'invalidated and expired' in p.inner_text('#intelligence')
    assert 'Harmonic state' in p.inner_text('.scan-grid')
    stats = p.evaluate("""async()=>{
      const counts=[0,0,0];
      for(const s of market.getSymbols().filter(s=>s!=='IHSG'&&market.getSnapshot(s).last_date===market.getSnapshot('IHSG').last_date)){
        const h=(await Intelligence.enrich(s,'1d',['score'])).harmonics;
        counts[0]+=Number(h.some(e=>e.score>=60));
        counts[1]+=Number(h[0]?.score>=60);
        counts[2]+=Number(h.find(e=>e.score>=60)?.state==='INVALIDATED');
      }
      return counts;
    }""")
    assert stats == [613,606,329], stats
    p.select_option('[aria-label=Preset]', '')
    p.select_option('[aria-label="Results timeframe"]','1m')
    p.wait_for_function("""()=>document.querySelector('#intelligence [role=status]').textContent.includes('provisional')""")
    assert '2026-12-31' not in p.inner_text('.scan-grid')
    assert '2026-12-18' in p.inner_text('.scan-grid')
    p.evaluate("goziShell.navigate('trading-journal')")
    p.get_by_text('Record trade',exact=True).wait_for()
    assert not errors, errors
    browser.close()
