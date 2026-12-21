"""Private loopback in a throwaway context, with no journal screenshots."""
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page()
    p.set_default_timeout(9000)
    p.goto('http://127.0.0.1:8789/#/trading-journal')
    root=p.locator('#shell-page')
    for label,value in [('Exit date','2025-01-02'),('Symbol','TEST'),('Entry','100'),('Exit','110'),('Trade note','temporary')]:
        root.get_by_label(label,exact=True).fill(value)
    root.get_by_text('Record trade').click()
    p.reload()
    p.wait_for_selector('#shell-page table td')
    assert 'temporary' in root.inner_text()
    with p.expect_download() as export:
        root.get_by_text('Export journal CSV').click()
    p.on('dialog',lambda d:d.accept())
    root.get_by_text('Delete',exact=True).click()
    assert not p.locator('#shell-page table td').count()
    root.get_by_label('Import CSV').set_input_files(export.value.path())
    p.wait_for_selector('#shell-page table td')
    export.value.delete()
    assert 'temporary' in root.inner_text()
    b.close()
