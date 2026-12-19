"""Run on the generated synthetic site only. Capture the Graphite interaction states."""
from pathlib import Path
import os
from time import perf_counter
from playwright.sync_api import sync_playwright

base=os.getenv("GOZI_DEMO_URL","http://127.0.0.1:8134/")
out=Path("docs/screenshots/v1.4")
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium")
    for w,h in [(1440,900),(1920,1080),(390,844)]:
        p=browser.new_page(viewport=dict(width=w,height=h))
        p.set_default_timeout(12000)
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.on("console",lambda msg:errors.append(msg.text) if msg.type=="error" else None)
        start=perf_counter()
        p.goto(base)
        p.wait_for_function("window.goziShell && !!currentChartData")
        assert p.evaluate("screenerData.metadata.scope==='demo' && currentTicker==='DEMO'")
        print(w,"load ms",round(1000*(perf_counter()-start)))
        def shot(name):
            p.wait_for_timeout(400)
            if w==1440 or name=='advanced':
                p.screenshot(path=str(out/f"{name}-{w}.png"))
        p.evaluate("""()=>{
          for(const k of ['ma1','ma2','rsi','stoch','crt'])setIndicatorActive(k,false);
          for(const k of ['hma','boll','dmi'])setIndicatorActive(k,true);
          zoomChart(110);
        }""")
        p.wait_for_selector('#leg-val-hma',state='attached')
        assert p.evaluate('extraStudies.size===3')
        shot('advanced')
        p.evaluate("""()=>{
          for(const k of ['hma','boll','dmi'])setIndicatorActive(k,false);
          setIndicatorActive('autoHarmonic',true);zoomChart(110);
        }""")
        assert p.evaluate("proItems().some(p=>p.name==='Gartley'&&p.state==='CONFIRMED')")
        assert p.locator('#auto-drawing-svg').get_by_text('Gartley',exact=False).count()
        shot("harmonic")
        p.evaluate("openIndSettingsModal('autoHarmonic')")
        p.locator('[data-pro=family]').select_option('Gartley')
        shot('properties')
        p.evaluate("saveIndSettingsModal()")
        p.evaluate("document.querySelector('#inspect-toggle').click()")
        p.locator('#harmonic-explorer [aria-pressed]').first.click()
        shot('explorer')
        p.evaluate("document.querySelector('#inspect-toggle').click(); setIndicatorActive('autoHarmonic',false)")
        start=perf_counter()
        p.evaluate("loadHTFChart('TEST','1d',0)")
        print(w,"switch ms",round(1000*(perf_counter()-start)))
        p.evaluate("setIndicatorActive('autoPattern',true);zoomChart(100)")
        assert p.locator('#auto-drawing-svg text').count()
        shot("patterns")
        p.evaluate("setIndicatorActive('autoPattern',false);setDrawTool('impulse')")
        box=p.locator('#drawing-svg').bounding_box()
        for i,y in enumerate([.73,.34,.58,.21,.41,.1]):
            p.mouse.click(box['x']+box['width']*(.16+i*.12),box['y']+box['height']*y)
        assert p.locator('#drawing-svg circle').count()==6
        shot('waves')
        print(w,'replay ms/bar',p.evaluate("""()=>{
          setIndicatorActive('autoHarmonic',true);toggleReplayMode();
          const t=performance.now();for(let i=0;i<10;i++)stepReplayBar(1);
          const ms=performance.now()-t;exitReplayMode();return ms/10;
        }"""))
        assert not errors,errors
        p.close()
    browser.close()
