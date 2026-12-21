"""Isolated browser storage and synthetic session responses. No archive writes."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for base, personal in [(os.environ['GOZI_DEMO_URL'], False), ('http://127.0.0.1:8787/', True)]:
        p = browser.new_page(viewport=dict(width=390, height=844))
        p.set_default_timeout(15000)
        p.add_init_script("""localStorage.setItem('gozi_v1_journalLite','{"invalid":"sentinel"}')""")
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.goto(base + '#/trading-journal')
        message = 'Cannot safely open' if personal else 'Personal only'
        p.get_by_text(message, exact=False).first.wait_for()
        assert not p.get_by_text('Record trade', exact=True).count()
        assert 'sentinel' in p.evaluate("localStorage.getItem('gozi_v1_journalLite')")
        if personal:
            fixture = dict(holidays=['2025-01-02'], sessions=[
                ['2025-01-02T09:00:00+07:00','2025-01-02T11:00:00+07:00'],
                ['2025-01-03T09:00:00+07:00','2025-01-03T11:00:00+07:00']])
            p.route('**/calendar', lambda route: route.fulfill(json=fixture))
            p.clock.set_fixed_time('2025-01-02T03:00:00Z')
            p.evaluate("goziShell.navigate('market/overview')")
            p.get_by_text('Listed holiday · next listed start in 1380 min',exact=False).wait_for()
            p.clock.set_fixed_time('2025-01-03T03:00:00Z')
            p.get_by_text('Inside listed interval',exact=False).wait_for()
        assert not errors, errors
        p.close()
    browser.close()
