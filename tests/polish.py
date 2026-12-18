"""Compact filters, sortable rows and manual versus indicator access."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

shots=Path('docs/screenshots/v1.2.7')
shots.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (1440,390):
        p=browser.new_page(viewport={'width':width,'height':900})
        errors=[]
        p.on('pageerror',lambda e: (print(e),errors.append(str(e))))
        p.set_default_timeout(10000)
        p.goto(os.getenv('GOZI_TEST_URL','http://127.0.0.1:8121/'))
        p.wait_for_function('!!window.goziShell')
        p.wait_for_timeout(450)
        metrics=p.evaluate('''()=>{
          const status=document.getElementById('status-info'),box=status.getBoundingClientRect();
          return {width:mainChart.priceScale('right').width(),plot:mainChart.timeScale().width(),
            end:box.right,vol:status.textContent.includes('Vol '),overflow:status.scrollWidth-status.clientWidth};
        }''')
        print('Chart',width,metrics)
        assert metrics['width']>=54 and metrics['plot']>0
        assert metrics['vol'] and metrics['end']<=width and metrics['overflow']<=1
        if width>768:
            p.click('#tab-screener')
        else:
            p.click('#global-toggle')
            p.click('a[href="#/screener"]')
        for key in ['crt','hedge','smc','div','vol','confluence','trend']:
            p.click('#sec-btn-'+key)
            assert p.get_attribute('#sec-btn-'+key,'aria-pressed')=='true'
        p.click('#advanced-toggle')
        p.fill('#flt-min-price','999999999')
        p.wait_for_function('renderedTickersList.length===0')
        p.click('#clear-limits')
        p.wait_for_selector('.ticker-link')
        p.click('#advanced-toggle')
        p.select_option('#flt-sort','TX_DESC')
        p.locator('#table-header-row button').filter(has_text='Price').click()
        assert p.evaluate("""renderedTickersList.every((sym,i,arr)=>!i ||
          market.getSnapshot(arr[i-1]).close>=market.getSnapshot(sym).close)""")
        first=p.locator('.ticker-link').first.inner_text()
        p.fill('#flt-ticker',first)
        p.wait_for_function('renderedTickersList.length===1')
        p.fill('#flt-ticker','')
        p.wait_for_function('renderedTickersList.length>1')
        p.locator('#flt-ticker').blur()
        p.mouse.move(0,0)
        p.wait_for_timeout(300)
        drawer=p.locator('#screener-drawer')
        drawer.screenshot(path=shots/f'screener-{width}.png')
        if width>768:
            p.screenshot(path=shots/'manual-menu.png')
            assert p.locator('.tool-section').count()==6
            for key in ['xabcd','abcd']:
                assert p.locator('#tool-'+key).inner_text()==key.upper()
            p.evaluate("favoriteIndicators.push('autoPattern');renderFavorites()")
            p.click('#favorites [data-indicator=autoPattern]')
            assert p.evaluate("activeDrawTool==='cursor' && indConfig.autoPattern.active")
        assert not errors,errors
        print('Passed',width)
        p.close()
    browser.close()
