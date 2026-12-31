"""Validate v2.1 shell and reactive workflows on the synthetic build."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (1440, 390):
        page = browser.new_page(viewport={'width': width, 'height': 844})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(10000)
        page.goto(os.environ['GOZI_DEMO_URL'])
        page.wait_for_function('window.goziShell && currentChartData && !switching')
        assert page.evaluate("screenerData.metadata.scope==='demo'")
        assert page.evaluate("activeChartTF==='1d' && !Object.values(indConfig).some(i=>i.active)")
        assert not page.is_visible('#screener-drawer')
        assert page.locator('#global-nav a').count() == 12
        assert page.evaluate("featureDirectory().every(row=>!/(economic|dividend) calendar/i.test(row.join(' ')))")

        def visit(path):
            page.evaluate('path=>goziShell.navigate(path)', path)

        for path, panel in [('symbols', 'all'), ('watchlist', 'watch')]:
            visit(path)
            page.wait_for_selector(f'#screener-drawer[data-panel="{panel}"]:visible')
        visit('settings')
        for tab in ['Data Health', 'Appearance', 'Workspace', 'Storage', 'About']:
            page.locator('.system-center nav').get_by_text(tab, exact=True).click()
            assert page.inner_text('.system-center section:visible > h2') == tab
            assert page.evaluate('document.body.scrollWidth<=innerWidth && document.querySelector("#shell-page").scrollWidth<=innerWidth')
        visit('workbench')
        page.select_option('[aria-label="Study type"]', 'calendar')
        page.wait_for_selector('.lab table')
        page.click('.strategy-switch [data-path=backtest]')
        page.wait_for_selector('#backtest-workspace')
        page.click('.strategy-switch [data-path=workbench]')
        page.wait_for_selector('.lab')
        visit('chart')
        page.evaluate("indConfig.rsi.period=20;setIndicatorActive('rsi',true)")
        page.reload()
        page.wait_for_function('window.goziShell && currentChartData && !switching')
        assert page.evaluate('indConfig.rsi.active && indConfig.rsi.period===20')
        assert not errors, errors
        print('Passed', width)
        page.close()
    browser.close()
