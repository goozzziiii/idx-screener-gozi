"""Use a local, explicitly synthetic public build with DEMO and TEST."""
import os
from playwright.sync_api import sync_playwright

URL = os.getenv("GOZI_DEMO_URL", "http://127.0.0.1:8146/")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
    for width in (1440, 1920, 390):
        page = browser.new_page(viewport=dict(width=width, height={1440:900,1920:1080,390:844}[width]))
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_default_timeout(5000)
        page.goto(URL)
        ready = "window.goziShell && !!currentChartData && !switching"
        page.wait_for_function(ready)
        assert page.evaluate("screenerData.metadata.scope==='demo'")
        page.click("#btn-layout-menu")
        page.select_option("#future-bars", "20")
        page.click("#btn-layout-menu")
        padded = "Math.abs(mainChart.timeScale().getVisibleLogicalRange().to - paneBars(0).length + 1 - 20)<0.01"
        page.wait_for_function(padded)
        page.reload()
        page.wait_for_function(ready)
        assert page.locator("#future-bars").input_value() == "20"
        page.evaluate("fitChart()")
        page.wait_for_function(padded)
        page.evaluate("toggleReplayMode()")
        assert page.evaluate("""async()=>{
            const svg=document.getElementById('drawing-svg');
            const rect=document.createElementNS('http://www.w3.org/2000/svg','rect');
            for(const [k,v] of Object.entries({width:16,height:16,fill:'#12fa34'}))rect.setAttribute(k,v);
            svg.append(rect);
            const result=chartImage(0);
            rect.remove();
            const {out,filename}=await result;
            const pixel=out.getContext('2d').getImageData(5,59,1,1).data;
            return pixel[0]===18 && pixel[1]===250 && pixel[2]===52 &&
                filename==='DEMO_1d_'+paneBars(0).at(-1).time+'.png';
        }""")
        page.click("#chart-tools-button")
        tools = page.locator("#chart-tools")
        assert float(tools.get_by_label("Entry", exact=True).input_value()) == page.evaluate(
            "currentChartData.candles.at(-1).close")
        for name, value in [("Capital · Rp", "10000000"), ("Entry", "1000"), ("Stop", "950"),
                            ("Gap fill · optional", "900"), ("Targets · comma separated", "1100")]:
            tools.get_by_label(name, exact=True).fill(value)
        tools.get_by_text("Calculate", exact=True).click()
        assert "Lots · 10" in tools.inner_text()
        assert "Gap loss · 100,000" in tools.inner_text()
        assert tools.evaluate("el=>el.scrollWidth<=el.clientWidth")
        tools.get_by_label("Entry", exact=True).fill("1001")
        assert "Lots · 10" not in tools.inner_text()
        tools.get_by_text("Calculate", exact=True).click()
        assert "IDX ticks" in tools.inner_text()
        page.keyboard.press("Escape")
        page.evaluate("exitReplayMode()")
        if width > 768:
            page.evaluate("paneStates[1].ticker='TEST'; setChartLayout('2v')")
            page.wait_for_function("!!paneStates[1].data")
            page.evaluate("zoomChart(65)")
            page.wait_for_function("Math.abs(chartAt(1).timeScale().getVisibleLogicalRange().to-paneBars(1).length+1-20)<0.01")
            assert page.evaluate("""()=>{
                const chart=chartAt(1),calls=[];
                const set=chart.setCrosshairPosition,clear=chart.clearCrosshairPosition;
                chart.setCrosshairPosition=(value,time)=>calls.push([value,time]);
                chart.clearCrosshairPosition=()=>calls.push(null);
                const bar=paneBars(1)[30];
                syncPointer(0,bar.time);
                syncPointer(0,'1900-01-01');
                chart.setCrosshairPosition=set;
                chart.clearCrosshairPosition=clear;
                return calls.length===2 && calls[0][0]===bar.close && calls[0][1]===bar.time && calls[1]===null;
            }""")
            assert page.evaluate("async()=>(await chartImage(1)).filename.startsWith('TEST_1d_')")
            page.evaluate("layoutSync.interval=false;loadSubPaneChart(1,'TEST','1w')")
            page.wait_for_function("paneStates[1].tf==='1w'")
            page.evaluate("toggleReplayMode();fitChart()")
            page.wait_for_function("chartAt(1).timeScale().getVisibleRange().to<=paneBars(0).at(-1).time")
            page.evaluate("exitReplayMode();setChartLayout('1')")
        assert not errors, errors
        page.close()
        print("Trading workspace passed", width)
