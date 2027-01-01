"""Full workspace routes and independent chart chrome."""
import os
from playwright.sync_api import sync_playwright

base = os.getenv('GOZI_TEST_URL', 'http://127.0.0.1:8121/')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    for width in (1440, 390):
        page = browser.new_page(viewport={'width':width,'height':900})
        errors = []
        page.on('pageerror', lambda e: (print(e),errors.append(e)))
        page.goto(base+'#/chart')
        page.wait_for_function('window.goziShell?.route==="chart"',timeout=15000)
        page.click('#global-toggle')
        page.wait_for_timeout(450)
        if width>768:
            page.mouse.move(0,0)
            page.screenshot(path='docs/screenshots/shell/chart.png')
            page.click('#rail-switch')
            assert page.is_visible('#global-nav') and not page.is_visible('#workspace-rail')
            page.click('#rail-switch')
            page.evaluate('toggleChartFullscreen()')
            assert not page.is_visible('#global-nav')
            page.evaluate('toggleChartFullscreen()')
            assert page.is_visible('#global-nav')
            page.click('#global-nav button')
            page.reload()
            page.wait_for_selector('body[data-nav=icons]')
            page.click('#global-nav button')
        before=page.evaluate('[currentTicker,activeChartTF,mainChart.timeScale().getVisibleLogicalRange()]')
        for route,selector in [('market/overview','article svg'),('market/rotation','.rotation-plot g'),
                               ('research','dl'),('financials','dl'),('news','.headlines'),
                               ('economic-calendar','details'),('screener','#shell-page #intelligence'),
                               ('backtest','#backtest-workspace'),('chart','#chart-section')]:
            print(width,route)
            if not page.is_visible('#global-nav'):
                page.click('#shell-head button')
            page.click(f'#global-nav [href="#/{route}"]')
            page.wait_for_selector(selector,timeout=8000)
            assert page.is_visible('#terminal-top-header')==(route=='chart')
            assert page.evaluate('document.body.scrollWidth<=innerWidth')
            if route=='market/rotation':
                page.locator('.rotation-tabs:visible').get_by_role('button',name='Thematic').click()
                page.locator('[data-picker=Universe]').click()
                page.locator('.rrg-menu:popover-open [data-value=rrg_theme]').click()
                page.locator('#rotation-matrix .market-table button').first.click()
                assert page.locator('#rotation-matrix .market-table button').first.inner_text() in page.inner_text('.rotation-board article:last-child h3')
            if route=='market/overview':
                page.mouse.move(0,0)
                page.screenshot(path=f'docs/screenshots/shell/overview-{width}.png')
        after=page.evaluate('[currentTicker,activeChartTF,mainChart.timeScale().getVisibleLogicalRange()]')
        assert before[:2]==after[:2] and abs(before[2]['to']-after[2]['to'])<1,(before,after)
        page.go_back()
        page.wait_for_selector('#backtest-workspace')
        page.go_forward()
        page.wait_for_selector('#chart-section')
        page.goto(base+'#/market/rotation')
        page.reload()
        page.wait_for_selector('.rotation-plot')
        assert not errors,errors
        page.close()
    browser.close()
