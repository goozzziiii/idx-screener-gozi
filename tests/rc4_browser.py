"""End-to-end journeys on the synthetic assembly, never on Personal."""
import os
import json
from math import isclose
from pathlib import Path
from playwright.sync_api import sync_playwright

out=Path(os.getenv('GOZI_SHOTS','/tmp/gozi-rc4'))
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width,height in [(1440,900),(390,844)]:
        p=b.new_page(viewport=dict(width=width,height=height))
        p.set_default_timeout(14000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('request',lambda r:errors.append('invalid endpoint') if '/study' in r.url or '/pipeline' in r.url else None)
        p.goto(os.environ['GOZI_DEMO_URL'])
        p.wait_for_function('window.goziShell && !!currentChartData')
        assert p.evaluate("screenerData.metadata.scope==='demo'")
        def shot(name):
            p.wait_for_timeout(260)
            assert p.evaluate('document.body.scrollWidth<=innerWidth')
            p.screenshot(path=out/f'{name}-{width}.png')
        def search(q):
            p.keyboard.press('Control+k')
            p.fill('#command-input',q)
            p.keyboard.press('Enter')
        if width==1440:
            p.click('#workspace-rail [data-action=screener]')
            p.wait_for_selector('.compact-scan .scan-grid tbody tr')
            p.evaluate("loadHTFChart('DEMO','1w',0)")
            p.locator('.compact-scan .scan-grid tbody').get_by_text('TEST',exact=True).click()
            p.wait_for_function("currentTicker==='TEST'&&activeChartTF==='1w'&&document.querySelector('.scan-grid tr.selected button')?.textContent==='TEST'")
            assert not p.locator('.compact-scan .mini-trend').count()
            shot('compact')
            p.click('#close-scan')
            p.evaluate("loadHTFChart('DEMO','1d',0)")
        p.evaluate("goziShell.navigate('market/overview')")
        p.wait_for_selector('[data-candidate=DEMO]')
        shot('overview')
        p.locator('[data-candidate=DEMO] button').first.click()
        p.wait_for_function("goziShell.route==='chart'&&currentTicker==='DEMO'")
        p.click('#compare-toggle')
        p.fill('[aria-label="Compare symbol"]','TEST')
        p.press('[aria-label="Compare symbol"]','Enter')
        p.wait_for_selector('.compare-plot canvas')
        p.select_option('[aria-label="Comparison mode"]','ratio')
        p.wait_for_selector('.compare-plot canvas')
        shot('compare')
        p.click('[aria-label="Remove TEST"]')
        p.click('#compare-toggle')
        assert not p.locator('.compare-plot').count()
        p.keyboard.press('Control+k')
        p.fill('#command-input','historical statistics')
        shot('features')
        p.press('#command-input','Enter')
        p.wait_for_selector('.lab')
        assert p.input_value('[aria-label="Study type"]')=='study'
        p.locator('.lab input[type=text]').first.fill('DEMO,TEST')
        for frame,n in [('1d',15),('1w',7)]:
            p.select_option('.lab [aria-label="Timeframe"]',frame)
            p.get_by_text('Run research',exact=True).click()
            p.get_by_text(f'{n} eligible events',exact=False).wait_for()
            assert 'interval withheld' in p.inner_text('.lab')
            if frame=='1d':shot('study')
        search('CRT win rate')
        p.locator('.lab input[type=text]').first.fill('DEMO')
        p.select_option('.lab [aria-label="Timeframe"]','1d')
        p.get_by_text('Run research',exact=True).click()
        p.get_by_text('Strategy win rate',exact=False).wait_for()
        print(width,p.inner_text('.lab article:nth-child(2)')[:450],flush=True)
        shot('strategy')
        with p.expect_download() as dl:
            p.get_by_text('Export synthetic JSON',exact=True).click()
        export=json.loads(dl.value.path().read_text())
        trades=export['trades']
        metrics=export['report']['metrics']
        assert len(trades)==4
        pnl=[]
        for trade in trades:
            assert trade['signalTime']<trade['entryDate']<=trade['exitDate']
            profit=(trade['exit']*.9975-trade['entry']*1.0015)*trade['lots']*100
            assert isclose(profit,trade['netPnL'])
            pnl.append(profit)
        assert isclose(sum(pnl)/1e8,metrics['total'])
        assert isclose(sum(pnl)/4,metrics['expectancy'])
        assert metrics['winRate']==sum(x>0 for x in pnl)/4==.5
        p.locator('.lab summary').first.click()
        assert p.locator('.lab input[type=number]').first.is_visible()
        assert p.evaluate('''()=>{
          const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
          svg.setAttribute('width',250);svg.setAttribute('height',160);
          document.body.append(svg);
          svg.innerHTML='<text x="80" y="80">Level</text>'+ '<text data-pattern="1" x="90" y="80">Pattern</text>'.repeat(2);
          arrangeSignalLabels(svg);
          const ys=Array.from(svg.querySelectorAll('text[data-pattern]'),t=>+t.getAttribute('y'));
          svg.remove();
          return ys.every(y=>Math.abs(y-80)>=16)&&Math.abs(ys[0]-ys[1])>=16;
        }''')
        search('News about a company')
        p.get_by_text('No archived headlines',exact=False).wait_for()
        assert not errors,errors
        p.close()
    b.close()
