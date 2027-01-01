"""Targeted navigation, provenance, cache and mobile checks on the synthetic site only."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport=dict(width=390, height=844))
    page.set_default_timeout(12000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(os.environ['GOZI_DEMO_URL'] + '#/chart')
    page.wait_for_function('window.goziShell && currentChartData && !switching')
    assert page.evaluate("screenerData.metadata.scope==='demo'")
    page.evaluate("""()=>{
      const row=market.getSnapshot('DEMO');
      Object.assign(row,{is_syariah:true,is_lq45:true,board:'MAIN',indices:['IDX30'],
        sector:'A',industry:'Banks - Regional',rsi14:65,tx_miliar:1234567.89,vol_ratio:3});
      market.getSnapshot('TEST').sector='B';
      market.getMacro=async()=>({rrg:[{sector:'IDXFINANCE',members:['DEMO']}]});
      renderSymbolSearchList();
    }""")
    assert page.locator('#gsfBtnSyariah').is_disabled()
    assert page.locator('#gsfCatMenu [data-val]:disabled').count() == 6
    assert not page.locator('#sym-search-list [title="Konstituen terverifikasi"]').count()
    assert page.evaluate("""()=>{
      const row=market.getSnapshot('DEMO');
      row.membership={verified:true,source:'Synthetic test only',as_of:'2000-01-01',
        indices:['IDX30'],board:'MAIN',syariah:true};
      if(verifiedMembership(row))return false;
      row.membership.as_of=market.getSnapshot('IHSG').last_date;
      syncSyariahToggleUI();renderSymbolSearchList();
      return isSyariahTicker(row)&&verifiedIndices(row).join()==='IDX30';
    }""")
    assert page.locator('#gsfCatMenu [data-val=IDX30]').is_enabled()
    assert page.locator('#gsfCatMenu [data-val=LQ45]').is_disabled()
    assert page.locator('#gsfCatMenu [data-val=PAPAN_UTAMA]').is_enabled()
    assert page.locator('#sym-search-list [title="Konstituen terverifikasi"]').all_text_contents() == ['IDX30']

    def visit(route):
        page.evaluate('route=>goziShell.navigate(route)', route)

    visit('market/overview')
    page.wait_for_selector('[data-candidate]')
    for width in (320, 360, 390, 430, 767, 1366):
        page.set_viewport_size(dict(width=width, height=844))
        for setup in ('Unusual Volume', 'Momentum Leaders'):
            page.select_option('[aria-label=Setup]', setup)
            assert page.locator('[data-candidate=DEMO]').evaluate("""row=>{
              const cells=[...row.children].slice(0,4);
              return row.scrollWidth<=row.clientWidth+1 && cells.every((el,i)=>
                el.scrollWidth<=el.clientWidth+1 && (!i||el.getBoundingClientRect().left>=
                  cells[i-1].getBoundingClientRect().right));
            }"""), (width, setup)
    page.evaluate("commands.get('HEAT').execute()")
    page.wait_for_selector('#equity-map .tiles button')
    assert page.evaluate("goziShell.route==='market/heatmap'")
    page.select_option('#equity-map [aria-label="Color by"]', 'vol_ratio')
    page.evaluate("""()=>{
      const original=Intelligence.history;window.reads=0;
      Intelligence.history=s=>{if(s!=='IHSG')window.reads++;return original(s);};
    }""")
    visit('market/rotation')
    page.wait_for_selector('.rotation-research', state='attached')
    assert page.locator('#shell-page [aria-label=Universe]').input_value() == 'sector'
    page.locator('[data-picker=Basket]').click()
    page.locator('.rrg-menu:popover-open [data-value=B]').click()
    reads = page.evaluate('reads')
    page.locator('[aria-label="Trail length"]').fill('5')
    page.wait_for_selector('.rotation-research', state='attached')
    assert page.evaluate('reads') == reads
    visit('market/heatmap')
    assert page.locator('#equity-map [aria-label="Color by"]').input_value() == 'vol_ratio'
    visit('market/rotation')
    page.wait_for_selector('.rotation-research', state='attached')
    assert page.locator('[aria-label=Basket] option:checked').text_content() == 'B'
    assert page.locator('[aria-label="Trail length"]').input_value() == '5'
    for path, label in [('screener','Sector or theme'), ('workbench','Universe'),
                        ('market/correlations','Member of')]:
        visit(path)
        for key in ('sector/A','rrg/IDXFINANCE','index/IDX30','theme/Banking'):
            page.wait_for_selector(f'#shell-page [aria-label="{label}"] option[value="{key}"]', state='attached')
    page.wait_for_selector('.relations canvas')
    page.select_option('.relations [aria-label=Correlation]', 'spearman')
    page.wait_for_selector('.relations canvas')
    reads = page.evaluate('reads')
    visit('market/network')
    page.wait_for_selector('.relations svg circle')
    assert page.locator('.relations [aria-label=Correlation]').input_value() == 'spearman'
    assert page.evaluate('reads') == reads
    assert not errors, errors
    print('Verified-only classification, mobile cells, HEAT, basket catalog, navigation and return caches passed')
