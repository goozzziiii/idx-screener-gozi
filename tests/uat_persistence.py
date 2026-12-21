"""Browser-only persistence, calculators and access boundaries in isolated profiles."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for url,personal in [(os.environ['GOZI_DEMO_URL'],False),('http://127.0.0.1:8787/',True)]:
        p=browser.new_page(viewport=dict(width=1440,height=900))
        p.set_default_timeout(15000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        def ready():
            p.wait_for_function('window.goziShell && !!currentChartData && !switching')
        def save(name):
            p.fill('#name-editor input',name)
            p.click('#name-editor footer>button:last-child')
        def button(root,name):
            p.locator(root).get_by_role('button',name=name,exact=True).click()
        def layout():
            p.click('#btn-layout-menu')
            p.click('#layouts')
        def templates():
            p.evaluate('indicatorStudio()')
            button('#indicator-studio','Templates')
        p.goto(url)
        ready()
        assert p.evaluate("localResearchMode()") == personal
        p.click('#chart-tools-button')
        for tab in ['Notes','Alerts']:
            assert bool(p.locator('#chart-tools').get_by_text(tab,exact=True).count())==personal
        for tab,inputs,expect in [
            ('Fees',{'Buy price':100,'Sell price':110,'Shares':10,'Buy fee %':1,'Sell fee %':1},'Net P&L · 79'),
            ('Average',{'Existing shares':20,'Average cost incl. fees':100,'Additional shares':10,'Purchase price':70},'Average cost · 90')]:
            button('#chart-tools',tab)
            for key,value in inputs.items():
                p.locator('#chart-tools').get_by_label(key,exact=True).fill(str(value))
            button('#chart-tools','Calculate')
            assert expect in p.inner_text('#chart-tools')
        button('#chart-tools','Done')
        templates()
        button('#indicator-studio','Save configuration')
        save('Original')
        button('#indicator-studio','Rename')
        save('Renamed')
        button('#indicator-studio','Done')
        p.evaluate("""()=>{
          if(sidebar.classList.contains('hidden'))toggleScreenerDrawer();
          switchScreenerTab('screener');sidebar.style.width='470px';
        }""")
        layout()
        button('#layout-editor','Save current layout')
        save('Layout A')
        layout()
        button('#layout-editor','Rename')
        save('Layout B')
        p.reload()
        ready()
        p.evaluate("sidebar.style.width='350px'")
        layout()
        button('#layout-editor','Layout B')
        p.wait_for_function("preferences.read('width-screener')===preferences.read('layouts2')[0].width && !sidebar.classList.contains('hidden')")
        assert p.evaluate("Math.abs(sidebar.clientWidth-preferences.read('layouts2')[0].width)<4")
        p.evaluate('toggleTools(true)')
        templates()
        button('#indicator-studio','Renamed')
        assert p.evaluate("JSON.stringify(indConfig)===JSON.stringify(preferences.read('indicatorSets2')[0].config)")
        templates()
        button('#indicator-studio','Delete')
        button('#indicator-studio','Done')
        layout()
        button('#layout-editor','Delete')
        assert p.evaluate("!preferences.read('layouts2').length&&!preferences.read('indicatorSets2').length")
        if personal:
            p.evaluate('''async()=>{
              const symbols=market.getSymbols().filter(s=>s!=='IHSG').slice(0,21);
              for(const s of symbols)await loadHTFChart(s,'1d',0);
              if(JSON.stringify(preferences.read('recent16'))!==JSON.stringify(symbols.slice(1).reverse()))
                throw Error('Recent symbol order or retention failed');
            }''')
            jump=p.evaluate("preferences.read('recent16')[4]")
            p.reload()
            ready()
            p.click('#chart-tools-button')
            button('#chart-tools','Recent')
            button('#chart-tools',jump)
            p.wait_for_function('s=>currentTicker===s && preferences.read("recent16")[0]===s',arg=jump)
        assert not errors,errors
        print('Persistence passed',personal)
        p.close()
    browser.close()
