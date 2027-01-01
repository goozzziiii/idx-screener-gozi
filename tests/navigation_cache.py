"""Run against a synthetic GOZI_DEMO_URL. Count calls rather than asserting wall-clock thresholds."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport=dict(width=1366, height=768))
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(os.environ['GOZI_DEMO_URL'] + '#/chart')
    page.wait_for_function("window.goziShell && currentChartData && !switching")
    page.evaluate("""async()=>{
      if(screenerData.metadata.scope!=='demo')throw Error('synthetic data only');
      const rows=screenerData['1d'].all_data;
      const sample=await market.getCandles('DEMO');
      for(let i=0;i<24;i++){
        const ticker='Z'+String(i).padStart(3,'0');
        rows[ticker]={...rows.DEMO,ticker,sector:'Sector '+i%11,industry:'Industry '+i};
      }
      const read=market.getCandles;
      market.getCandles=async s=>s.startsWith('Z')?sample:read(s);
      market.getMacro=async()=>({rrg:[{sector:'PROXY',members:['Z000','Z001']}]});
      window.calls={reads:0,sentiment:0,rotation:0,alignment:0};
      for(const [obj,k,c] of [[market,'getCandles','reads'],[MarketMath,'sentiment','sentiment'],
        [MarketMath,'rotation','rotation'],[MarketMath,'align','alignment']]){
        const prior=obj[k];
        obj[k]=(...args)=>{calls[c]++;return prior(...args);};
      }
      // Leave while the first async route is loading. Its late toolbar belongs to Overview.
      goziShell.navigate('market/overview');goziShell.navigate('market/rotation');
    }""")

    def go(route):
        page.evaluate("path=>goziShell.navigate(path)", route)

    def ready():
        page.wait_for_function("document.querySelector('.rrg-status')?.textContent.includes(' eligible · ')")

    def choose(name, value):
        page.locator(f'[data-picker="{name}"]').click()
        page.locator(f'.rrg-menu:popover-open [data-value="{value}"]').click()
        ready()

    ready()
    page.wait_for_function('calls.sentiment===1')
    assert page.locator('#shell-head .market-tabs').count() == 1
    assert page.locator('[data-picker="Show trails"]').inner_text() == 'All'
    choose('Universe', 'industry')
    assert page.locator('.rotation-plot g').count() == 10
    assert page.locator('#rotation-matrix tbody tr').count() == 24
    initial = page.evaluate('calls')
    for cap, count in [('20', 20), ('all', 24), ('10', 10)]:
        choose('Show trails', cap)
        assert page.locator('.rotation-plot g').count() == count
        assert page.locator('#rotation-matrix tbody tr').count() == 24
    assert initial == page.evaluate('calls')
    choose('Universe', 'rrg')
    assert page.locator('[data-picker="Show trails"]').inner_text() == 'All'
    initial = page.evaluate('calls')
    choose('Universe', 'industry')
    choose('Universe', 'sector')
    assert initial == page.evaluate('calls')
    choose('Universe', 'industry')
    choose('Return window', '5')
    changed = page.evaluate('calls')
    assert changed['rotation'] > initial['rotation'] and changed['reads'] == initial['reads']
    choose('Return window', '20')
    assert changed == page.evaluate('calls')
    for width, height in [(1280,720),(1366,768),(1440,900),(1920,1080),(390,844),(320,720)]:
        page.set_viewport_size(dict(width=width, height=height))
        assert page.evaluate("""()=>{
          const shell=document.querySelector('#shell-page'),table=document.querySelector('#rotation-matrix>.market-table');
          if(shell.scrollWidth>shell.clientWidth+1)return false;
          if(innerWidth<961)return shell.scrollHeight>shell.clientHeight&&table.scrollHeight===table.clientHeight;
          return shell.scrollHeight<=shell.clientHeight+1&&table.scrollHeight>table.clientHeight;
        }"""), width
    page.set_viewport_size(dict(width=1366, height=768))
    page.locator('#rotation-matrix>.market-table').evaluate('e=>e.scrollTop=105')
    go('market/overview')
    page.wait_for_selector('#sentiment .gauge',state='attached')
    page.get_by_role('button',name='Sentiment & Breadth',exact=True).click()
    page.select_option('[aria-label="Sentiment history range"]','21')
    page.evaluate('window.originalGauge=document.querySelector("#sentiment .gauge")')
    go('market/rotation')
    ready()
    assert page.locator('#rotation-matrix>.market-table').evaluate('e=>e.scrollTop') == 105
    assert page.locator('.rotation-plot g').count() == 10
    go('market/overview')
    assert page.locator('[aria-label="Sentiment history range"]').input_value() == '21'
    assert page.evaluate('document.querySelector("#sentiment .gauge")===originalGauge')
    assert changed == page.evaluate('calls')
    go('settings')
    page.get_by_role('button',name='Appearance',exact=True).click()
    go('market/heatmap')
    go('settings')
    assert page.locator('.system-center section:visible h2').inner_text() == 'Appearance'
    go('news')
    page.select_option('#shell-page [aria-label=Instrument]','TEST')
    go('workbench')
    page.get_by_label('Symbols · comma separated').fill('TEST')
    go('news')
    assert page.locator('#shell-page [aria-label=Instrument]').input_value() == 'TEST'
    go('workbench')
    assert page.get_by_label('Symbols · comma separated').input_value() == 'TEST'
    page.evaluate("preferences.write('baskets15',[{name:'One',members:['TEST']}])")
    go('market/rotation')
    page.evaluate("MarketDesk.jump('market/rotation','custom')")
    ready()
    assert page.locator('.rrg-name button').first.inner_text() == 'One'
    go('market/overview')
    assert page.evaluate('calls.sentiment') == 1
    # Watchlist changes invalidate a dependent Factor Lab result, not market breadth.
    go('research/factors')
    page.select_option('[aria-label="Study universe"]','selected')
    page.wait_for_function("document.querySelector('.factor-lab [role=status]')?.textContent.includes('Daily close')")
    page.evaluate("window.factorRoot=document.querySelector('.factor-lab')")
    go('chart')
    page.evaluate("togglePinTicker({stopPropagation(){}},'TEST')")
    go('research/factors')
    assert page.evaluate("document.querySelector('.factor-lab')!==factorRoot")
    go('market/overview')
    assert page.evaluate('calls.sentiment') == 1
    # A same-day data revision changes cache identity, even with unchanged ticker count.
    page.evaluate("screenerData.metadata.dataset='updated';goziShell.navigate('market/overview')")
    page.wait_for_function('calls.sentiment===2')
    assert page.evaluate('calls.reads') > changed['reads']
    assert page.evaluate('document.querySelector("#sentiment .gauge")!==originalGauge')
    assert not errors, errors
    print('Navigation, shared history, dataset revisions, view state, chart caps and scrolling passed')
