"""Run against the local chart. Inject only synthetic results into the overlay cache."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport={"width":1440,"height":900})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GOZI_TEST_URL','http://127.0.0.1:8121/'))
    ready = 'window.goziShell && !!currentChartData'
    page.wait_for_function(ready)
    page.evaluate("setIndicatorActive('autoHarmonic',true);chartStyle.precision=2")
    for family, prices, actual in [('Gartley',[100,200,138.2,172],121.4),
                                   ('Shark',[100,200,150,215],100),
                                   ('ABCD',[200,140,170],110)]:
        for sign in [1,-1]:
            for confirmed in [False,True]:
                page.evaluate("""([family,prices,actual,sign,confirmed])=>{
                  const stream=harmonicStream({percent:2});
                  const sequence=[...prices,actual+25];
                  if(confirmed)sequence.push(actual,actual+12);
                  sequence.forEach((v,time)=>{
                    const close=sign===1?v:400-v;
                    stream.push({time,close,high:close,low:close});
                  });
                  const p=structuredClone([...stream.results.values()].find(p=>p.name===family));
                  if(p.state!==(confirmed?'CONFIRMED':'FORMING'))throw Error(family+' '+p.state);
                  const mid=currentChartData.candles.at(-1).close;
                  const map=v=>mid*(1+(v-(sign===1?150:250))/1000);
                  const range=mainChart.timeScale().getVisibleLogicalRange();
                  const center=Math.round((range.from+range.to)/2);
                  p.anchors.forEach((a,i)=>{a.index=center+(i-prices.length)*5;a.price=map(a.price)});
                  for(const k of ['high','low','projected','invalidation'])p.prz[k]=map(p.prz[k]);
                  const before=JSON.stringify(p);
                  proScan().items=[p];
                  indConfig.autoHarmonic.minScore=0;
                  renderAllOverlays();
                  const svg=document.querySelector('#auto-drawing-svg');
                  const text=id=>svg.querySelector('[data-level="'+id+'"]').textContent;
                  for(const key of ['high','low'])if(text(key)!==chartPrice(p.prz[key]))throw Error(key);
                  const start=confirmed?map(sign===1?actual:400-actual):p.prz.projected;
                  const prev=map(sign===1?prices.at(-1):400-prices.at(-1));
                  const targets=svg.querySelectorAll('[data-target]');
                  if(targets.length!==3)throw Error('Missing targets');
                  targets.forEach((line,i)=>{
                    const pct=[33,66,100][i],id='TP'+(i+1);
                    const value=((100-pct)*start+pct*prev)/100;
                    const y=candleSeries.priceToCoordinate(value);
                    if(Math.abs(y-line.getAttribute('y1'))>1e-6||line.getAttribute('y1')!==line.getAttribute('y2')
                       ||+line.getAttribute('x2')<=+line.getAttribute('x1')
                       ||text(id)!==id+' '+pct+'% · '+chartPrice(value))throw Error(family+' '+id+' '+text(id));
                  });
                  if(JSON.stringify(p)!==before)throw Error('Result changed');
                }""",[family,prices,actual,sign,confirmed])
    page.evaluate('''()=>{
      const end=proItems()[0].anchors.at(-1);
      mainChart.timeScale().setVisibleLogicalRange({from:end.index-48,to:end.index+3});
    }''')
    page.wait_for_function('''()=>{
      const line=document.querySelector('#auto-drawing-svg [data-target=TP3]');
      const anchors=proItems()[0].anchors;
      return line && Math.abs(+line.getAttribute('x1')-mainChart.timeScale().logicalToCoordinate(anchors.at(-1).index))<.01
        && Math.abs(+line.getAttribute('y1')-candleSeries.priceToCoordinate(anchors.at(-2).price))<.01
        && document.querySelector('[data-level=TP3]').getAttribute('text-anchor')==='end';
    }''',timeout=4000)
    page.evaluate("openIndSettingsModal('autoHarmonic')")
    for key in ['showTP2','showPrzPrices']:
        page.locator(f'[data-pro={key}]').uncheck()
    page.select_option('[data-pro=targetStyle]','Dotted')
    page.fill('[data-pro=targetColor]','#336699')
    page.evaluate('saveIndSettingsModal();renderAllOverlays()')
    assert page.locator('#auto-drawing-svg [data-target]').count()==2
    assert not page.locator('[data-level=high],[data-level=low],[data-target=TP2]').count()
    assert page.locator('#auto-drawing-svg [data-target=TP1]').get_attribute('stroke')=='#336699'
    assert page.locator('#auto-drawing-svg [data-target=TP3]').get_attribute('stroke-dasharray')=='1 3'
    page.reload()
    page.wait_for_function(ready)
    assert page.evaluate("""()=>{const c=indConfig.autoHarmonic;
        return !c.showTP2&&!c.showPrzPrices&&c.showTP1&&c.showTP3&&c.targetColor==='#336699'&&c.targetStyle==='Dotted'}""")
    assert not errors, errors
    browser.close()
    print('12 harmonic projections, PRZ prices, settings and persistence passed')
