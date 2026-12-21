"""Initial personal archive only. Delete the temporary browser download after checking row count."""
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page(viewport=dict(width=1920,height=1080))
    p.set_default_timeout(90000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('http://127.0.0.1:8787/#/screener')
    p.wait_for_selector('.scan-grid tbody tr')
    p.evaluate("""()=>{
      toggleTheme();
      preferences.write('intel15',{columns:['close','marketRank','sectorExcess'],inspector:true,filter:{join:'AND',
       rules:['1d','1w','1m'].map(tf=>({tf,key:'rsi',op:'between',value:'0,100'}))}});
      ResearchDesk.launch({});
    }""")
    p.wait_for_function("document.querySelector('#intelligence [role=status]').textContent.includes('matches')")
    print(p.inner_text('#intelligence [role=status]'))
    assert '608 matches' in p.inner_text('#intelligence [role=status]')
    assert p.evaluate('document.body.scrollWidth<=innerWidth')
    with p.expect_download() as download:
        p.locator('#intelligence').get_by_text('Export CSV',exact=True).click()
    assert len(download.value.path().read_text().splitlines())==609
    download.value.delete()
    p.locator('#intelligence').get_by_role('button',name='Filter Builder',exact=True).click()
    with p.expect_download() as export:
        p.get_by_text('Export study rules',exact=True).click()
    import json
    rules=json.loads(export.value.path().read_text())
    export.value.delete()
    assert [r['tf'] for r in rules['rules']]==['1d','1w','1m']
    assert not errors,errors
    b.close()
