"""Check the two overview views against the isolated, two-stock Pages build."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (390, 1366, 1440):
        page = browser.new_page(viewport=dict(width=width, height=900 if width == 1440 else 768))
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(os.environ['GOZI_DEMO_URL'] + '#/market/overview')
        page.wait_for_selector('#sentiment .gauge', state='attached')
        assert page.evaluate("screenerData.metadata.scope==='demo'")
        assert not page.locator('.sentiment-track i').count()
        assert 'Insufficient' in page.locator('.brief-regime').inner_text()
        assert not page.locator('#sentiment').is_visible()
        assert not page.locator('#equity-map,#annual-range,.market-leaders').count()
        assert page.locator('.overview-news li > a').count() <= 4
        plot = page.locator('.pro-pulse svg')
        assert plot.locator('[data-series=ma]').evaluate('line=>line.points.length') == 30
        history = page.evaluate("async()=> (await Intelligence.history('IHSG'))['1d'].candles")
        rect = plot.bounding_box()
        for offset in (0, 29):
            window = history[len(history)-49+offset:len(history)-29+offset]
            mean = sum(candle['close'] for candle in window) / 20
            plot.hover(position={'x': 1 if offset == 0 else rect['width']-1, 'y': 30})
            tip = page.locator('.pro-pulse output').inner_text()
            assert window[-1]['time'] in tip
            assert abs(float(tip.split('MA20 ')[1].replace(',', '.'))-mean) < .00051
        if width >= 1366:
            assert page.locator('#shell-page').evaluate('e=>e.scrollHeight<=innerHeight*1.5')
            sizes = page.locator('.pro-pulse > *').evaluate_all('els=>els.map(e=>[e.offsetWidth,e.offsetHeight])')
            assert len(set(h for w,h in sizes)) == 1
            assert abs(sizes[0][0]/sum(w for w,h in sizes)-.4) < .01
        brief = page.locator('.pro-brief')
        assert brief.locator('p').count() == 2
        assert brief.locator('strong.direction-mixed').count() == 2
        assert not brief.locator('button,details').count()
        assert page.evaluate("document.querySelector('.pro-brief').textContent.includes(market.getSnapshot('IHSG').last_date)")
        for label in ('High RVOL', 'Global', 'View details →', '52-Week Range', 'Overview'):
            page.get_by_role('button', name=label, exact=True).click()
            assert page.evaluate('document.querySelector("#shell-page").scrollWidth<=document.querySelector("#shell-page").clientWidth')
            if label == 'High RVOL':
                assert page.locator('.market-home').get_by_text('RVOL', exact=True).is_visible()
            if label == '52-Week Range':
                page.wait_for_selector('#annual-range table')
                assert not page.locator('#sentiment').is_visible()
            if label == 'View details →':
                assert not page.locator('#annual-range').count()
                assert page.locator('article#sentiment-research').is_visible()
                assert not page.locator('.market-depth details').count()
                assert page.locator('#sentiment').is_visible()
                page.select_option('[aria-label="Sentiment history range"]', '21')
                assert page.locator('.history-plot').count() == 2
                assert page.locator('.market-depth .breadth').is_visible()
        page.select_option('[aria-label="Setup"]', 'Unusual Volume')
        assert 'RVOL' in page.locator('.brief-list').inner_text()
        assert not page.locator('.snapshot-card td small').count()
        # A missing session close breaks twenty windows, without compressing the timeline.
        if width == 1440:
            page.evaluate("""async()=>{
              const source=await Intelligence.history('IHSG'), prior=Intelligence.history;
              const copy=structuredClone(source);
              copy['1d'].candles.at(-25).close=null;
              Intelligence.history=async symbol=>symbol==='IHSG'?copy:prior(symbol);
              const test=market.getSnapshot('TEST');
              market.getMacro=async()=>({macro:{
                TEST:{...test,last_date:copy['1d'].candles.at(-2).time},
                DEMO:market.getSnapshot('DEMO'),
                UNDATED:{...test,last_date:null}
              }});
              screenerData.metadata.version='missing-session-fixture';
              goziShell.navigate('chart');goziShell.navigate('market/overview');
            }""")
            page.wait_for_selector('.pro-pulse svg')
            assert page.locator('.snapshot-card td small').all_inner_texts()==[history[-2]['time'],'Date unavailable']
            assert plot.locator('[data-series=ma]').evaluate_all('lines=>lines.map(l=>l.points.length)') == [5,5]
            plot.hover()
            assert 'MA20 —' in page.locator('.pro-pulse output').inner_text()
        page.evaluate("goziShell.navigate('settings')")
        page.get_by_role('button', name='Methodology & Disclosures').click()
        assert 'midrank' in page.locator('.system-center section:visible').inner_text()
        assert not errors, errors
        page.close()
        print('Passed', width)

    # The second history pass was removed. Simulate busy rendering for the layout regression.
    page = browser.new_page()
    page.goto(os.environ['GOZI_DEMO_URL'] + '#/chart')
    page.wait_for_function('window.goziShell && currentChartData && !switching')
    page.evaluate("""async()=>{
      if(screenerData.metadata.scope!=='demo')throw Error('Synthetic build required');
      const rows=screenerData['1d'].all_data,coverage=await market.loadCoverage();
      const sample=await Intelligence.history('DEMO'),original=Intelligence.history;
      window.historyReads=0;
      Intelligence.history=async symbol=>{
        if(!symbol.startsWith('Z'))return original(symbol);
        window.historyReads++;
        return sample;
      };
      for(let i=0;i<24;i++){
        const ticker='Z'+String(i).padStart(3,'0');
        rows[ticker]={...rows.DEMO,ticker,rsi14:60+i,tx_miliar:i,sector:i%2?'A':'B'};
        coverage.eligible.push(ticker);
      }
      market.loadCoverage=async()=>market.coverage=coverage;
      goziShell.navigate('market/overview');
    }""")
    page.wait_for_selector('.history-grid', state='attached')
    assert page.evaluate('historyReads') == 24
    page.locator('.sentiment-data').evaluate("el=>el.setAttribute('aria-busy','true')")
    assert page.locator('[data-candidate]').count() == 8
    assert page.evaluate("""()=>{
      const rows=market.coverage.eligible.map(market.getSnapshot);
      const expected=DailyBrief.rank(rows,'Momentum Leaders',market.coverage.as_of);
      return [...document.querySelectorAll('[data-candidate]')].every((e,i)=>e.dataset.candidate===expected[i].ticker);
    }""")
    for busy in (True, False):
        if not busy:
            page.locator('.sentiment-data').evaluate("el=>el.removeAttribute('aria-busy')")
            page.wait_for_selector('.sentiment-data:not([aria-busy])', state='attached')
        for w,h in [(1280,720),(1366,768),(1440,900),(1920,1080)]:
            page.set_viewport_size(dict(width=w, height=h))
            page.get_by_role('button', name='Overview', exact=True).click()
            assert page.evaluate("""()=>{
              const cards=document.querySelectorAll('.overview-bottom>article');
              return Math.abs(cards[0].offsetWidth-cards[1].offsetWidth)<=1;
            }""")
            page.get_by_role('button', name='Sentiment & Breadth', exact=True).click()
            for scroll in (0,190,490,850):
                assert page.evaluate("""y=>{
                  document.querySelector('#shell-page').scrollTop=y;
                  const boxes=['.breadth-line:last-child','.market-depth .breadth','.risk-strip',
                    '.participation','#sentiment-research'].map(s=>document.querySelector(s).getBoundingClientRect());
                  return boxes.slice(1).every((box,i)=>box.top>=boxes[i].bottom);
                }""",scroll)
    page.close()
