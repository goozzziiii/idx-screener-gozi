"""Use an isolated Personal browser profile and no screenshots."""
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (1440,390):
        p=b.new_page(viewport=dict(width=width,height=844))
        p.set_default_timeout(9000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto('http://127.0.0.1:8789/')
        p.wait_for_function('window.goziShell && !!currentChartData')
        p.click('#chart-tools-button')
        root=p.locator('#chart-tools')
        def click(name):
            root.get_by_text(name,exact=True).first.click()
        for name,value in [('Capital · Rp','10000000'),('Entry','1000'),('Stop','950'),('Targets · comma separated','1100,1200')]:
            root.get_by_label(name,exact=True).fill(value)
        click('Calculate')
        assert 'Lots · 20' in root.inner_text()
        click('Notes')
        root.locator('textarea').fill('test note')
        click('Alerts')
        root.get_by_label('Threshold').fill('0.01')
        click('Add alert')
        click('Disable')
        click('Delete')
        click('Recent')
        click('Clear history')
        p.reload()
        p.wait_for_function('window.goziShell && !!currentChartData')
        p.click('#chart-tools-button')
        click('Notes')
        assert root.locator('textarea').input_value()=='test note'
        click('Delete note')
        assert root.locator('textarea').input_value()==''
        assert p.evaluate("preferences.read('priceHistory').length===1")
        assert not errors,errors
        print('Tools passed',width)
        p.close()
