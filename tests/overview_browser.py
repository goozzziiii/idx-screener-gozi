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
        page.wait_for_selector('#sentiment .gauge')
        assert page.evaluate("screenerData.metadata.scope==='demo'")
        assert not page.locator('.sentiment-track i').count()
        assert 'Insufficient' in page.locator('.brief-regime').inner_text()
        for label in ('Full history', '30 sessions', 'View details →', 'Overview'):
            page.get_by_role('button', name=label, exact=True).click()
            assert page.evaluate('document.querySelector("#shell-page").scrollWidth<=document.querySelector("#shell-page").clientWidth')
            if label == 'View details →':
                page.select_option('[aria-label="Sentiment history range"]', '21')
                assert page.locator('.history-plot').count() == 2
                assert page.locator('.market-depth .breadth').is_visible()
        page.select_option('[aria-label="Setup"]', 'Unusual Volume')
        assert 'RVOL' in page.locator('.brief-list').inner_text()
        assert not errors, errors
        page.close()
        print('Passed', width)
