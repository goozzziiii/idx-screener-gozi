"""Measure retained DOM and listeners after cycling tabs and comparison panes."""
import os
from playwright.sync_api import sync_playwright


def cycle(page):
    page.evaluate("newChartTab('TLKM','1w')")
    page.evaluate("setChartLayout('4')")
    page.wait_for_function("paneStates.every(p=>!!p.data)")
    page.evaluate("setChartLayout('1');closeTab(1)")
    page.wait_for_function("!switching && currentTicker==='BBCA'")


def counters(page, cdp):
    page.wait_for_timeout(500)
    cdp.send('HeapProfiler.collectGarbage')
    counts = cdp.send('Memory.getDOMCounters')
    counts['canvas'] = page.evaluate("document.querySelectorAll('canvas').length")
    print(counts, 'heap bytes', cdp.send('Runtime.getHeapUsage')['usedSize'])
    return counts


with sync_playwright() as engine:
    browser = engine.chromium.launch(executable_path='/usr/bin/chromium')
    tab = browser.new_page(viewport=dict(width=1440, height=900))
    errors = []
    tab.on('pageerror', lambda e: errors.append(e.stack))
    tab.goto(os.getenv('GOZI_TEST_URL', 'http://127.0.0.1:8000/'))
    tab.wait_for_function('!!currentChartData && !switching')
    client = tab.context.new_cdp_session(tab)
    cycle(tab)
    baseline = counters(tab, client)
    for _ in range(4):
        cycle(tab)
        result = counters(tab, client)
        assert result['canvas'] == baseline['canvas']
    assert result['jsEventListeners'] <= baseline['jsEventListeners'] + 5
    assert not errors, errors
    browser.close()
