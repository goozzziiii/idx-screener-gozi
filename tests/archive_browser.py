from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for w,h in [(1440,900),(1920,1080),(390,844)]:
        p=browser.new_page(viewport=dict(width=w,height=h))
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('request',lambda r:errors.append(r.url) if not r.url.startswith('http://127.0.0.1:8787/') else None)
        p.goto('http://127.0.0.1:8787/')
        p.wait_for_function('window.goziShell && !!currentChartData',timeout=12000)
        assert p.evaluate("market.getSymbols().length===919 && screenerData.metadata.source==='idx_archive'")
        assert p.evaluate("market.getProfile('BBCA').then(Boolean)")
        for sym,tf in [('ETWA','1d'),('EDGE','1w'),('ALKA','1d'),('IHSG','1m'),('BBCA','1d')]:
            assert p.evaluate('([s,t])=>loadHTFChart(s,t,0)',[sym,tf])
        p.evaluate("setIndicatorActive('autoHarmonic',true);toggleReplayMode();stepReplayBar(1);exitReplayMode();runQuickTest()")
        assert p.evaluate('quickResult.querySelector("dl")!==null')
        p.evaluate("validationDialog()")
        p.locator("#data-validation nav").get_by_text("Indicators").click()
        with p.expect_download() as export:
            p.get_by_text("Export indicator CSV").click()
        assert len(export.value.path().read_text().splitlines())==321
        assert not errors,errors
        print('private',w,'OK')
        p.close()
    browser.close()
