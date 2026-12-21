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
            p.click('#workspace-rail [data-action=screener]')
        else:
            p.click('#global-toggle')
            p.click('a[href="#/screener"]')
        preset=p.locator('#intelligence [aria-label=Preset]')
        for key in ['crt','hedge','smc','div','vol','trend']:
            preset.select_option(key+'/ALL')
            p.wait_for_selector('.criteria button')
        preset.select_option('Momentum')
        p.locator('#intelligence').get_by_text('Filter Builder',exact=True).first.click()
        field=p.locator('[aria-label=Field]').first
        field.select_option('confluence')
        field.select_option('close')
        p.locator('[aria-label="Value or low,high"]').first.fill('999999999')
        p.get_by_text('Run scan',exact=True).click()
        p.wait_for_function("document.querySelector('#intelligence [role=status]').textContent.startsWith('0 matches')")
        preset.select_option('')
        p.wait_for_selector('.scan-grid tbody tr')
        p.locator('.scan-grid th button').filter(has_text='Price').first.click()
        rows=p.locator('.scan-grid tbody tr')
        symbols=rows.locator('button').all_inner_texts()
        assert len(symbols)>1 and p.evaluate('arr=>arr.every((s,i)=>!i||market.getSnapshot(arr[i-1]).close>=market.getSnapshot(s).close)',symbols)
        search=p.get_by_label('Ticker or sector')
        search.fill(symbols[0])
        assert rows.count()==1
        search.fill('')
        assert rows.count()>1
        search.blur()
        drawer=p.locator('#intelligence')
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
