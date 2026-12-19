"""Offline end-to-end refresh. Run with Python Playwright and set GOZI_PYTHON to backend Python."""
import os
import subprocess
import sys
from playwright.sync_api import sync_playwright

script = """
from test_personal import Personal
from backend.gozi.local import server
fixture=Personal()
fixture.setUp()
fixture.run_import(fixture.days)
with server(fixture.root/'store',0) as http:
    fixture.run_import(['2025-01-31'],price=109)
    print('PORT',http.server_port,flush=True)
    http.serve_forever()
"""
with subprocess.Popen([os.getenv("GOZI_PYTHON",sys.executable),"-u","-c",script],
                      env=dict(os.environ,PYTHONPATH="tests:."),stdout=subprocess.PIPE,text=True) as proc:
    try:
        port=next(line.split()[1] for line in proc.stdout if line.startswith('PORT '))
        origin='http://127.0.0.1:'+port
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
            page=browser.new_page()
            page.set_default_timeout(10000)
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('request',lambda r:errors.append(r.url) if not r.url.startswith(origin+'/') else None)
            page.goto(origin+'/')
            page.wait_for_function("currentChartData?.candles.at(-1).close===105")
            page.evaluate("setIndicatorActive('wma',true)")
            with page.expect_navigation():
                page.get_by_role('button',name='Refresh Data').click()
            page.wait_for_function("currentChartData?.candles.at(-1).close===109")
            assert page.evaluate("market.getSnapshot('BBCA').last_date==='2025-01-31'")
            assert page.evaluate("extraStudies.get('wma').values[0].at(-1)>105")
            if os.getenv("GOZI_CAPTURE_FIXTURE")=="1":
                page.evaluate("""()=>{
                  validationDialog();
                  const banner=document.createElement("strong");
                  banner.textContent="SYNTHETIC CSV FIXTURE · LOCAL ONLY";
                  banner.style.cssText="display:block;background:#ffb15a;color:#10141c;padding:8px";
                  document.querySelector("#data-validation nav").before(banner);
                }""")
                page.screenshot(path="docs/screenshots/v1.4.1/personal.png")
            assert not errors,errors
            browser.close()
    finally:
        proc.terminate()
