"""Capture only demo fixtures. Never screenshot Personal."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

out=Path(os.getenv('GOZI_SHOTS','/tmp/intelligence-rc'))
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width,height in [(1440,900),(390,844)]:
        for stage,url in [('before',os.getenv('GOZI_BASE_URL')),('after',os.environ['GOZI_DEMO_URL'])]:
            if not url:
                continue
            p=b.new_page(viewport=dict(width=width,height=height))
            p.set_default_timeout(12000)
            errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.goto(url)
            p.wait_for_function("window.goziShell && !!currentChartData")
            assert p.evaluate("screenerData.metadata.scope==='demo'")
            p.evaluate("""market.getNews=async()=>({articles:Array.from({length:19},(_,i)=>({
              source:'Synthetic · fixture',url:'https://example.org/'+i,tickers:[],
              title:['DEMO · Inflation update','DEMO · Earnings review','DEMO · Oil price bulletin','DEMO · Monetary policy'][i%4]+' #'+i,
              published_at:'2025-12-31T08:'+String(59-i)+':00Z'}))})""")
            for path,selector in [('market/overview','.pro-pulse svg'),('news','.headlines a'),('screener','#intelligence'),('settings','#shell-page article')]:
                p.evaluate('path=>goziShell.navigate(path)',path)
                p.locator(selector).first.wait_for()
                p.wait_for_timeout(300)
                assert p.evaluate("document.body.scrollWidth<=innerWidth")
                p.screenshot(path=out/f"{stage}-{path.split('/')[-1]}-{width}.png")
                if stage=='before':
                    continue
                if path=='news':
                    assert p.locator('.headlines a').count()==15
                    p.get_by_role('button',name='Next',exact=True).last.click()
                    assert p.locator('.headlines a').count()==4
                    p.select_option('[aria-label="Reading mode"]','reader')
                    p.fill('[aria-label="Search headlines"]','inflation')
                    assert p.locator('.headlines a').count()==5
                    assert 'Publisher text' in p.inner_text('.headlines')
                    p.select_option('[aria-label="categories"]','Policy')
                    assert 'No matching' in p.inner_text('.headlines')
                if path=='market/overview':
                    p.select_option('[aria-label="Setup"]','Confirmed Harmonics')
                    p.get_by_text('No eligible observations',exact=False).first.wait_for()
            assert not errors,errors
            print(stage,width,'passed')
            p.close()
    b.close()
