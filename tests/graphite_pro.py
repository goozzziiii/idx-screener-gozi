import os
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium')
 for width in [1440,390]:
  p=b.new_page(viewport=dict(width=width,height=844))
  p.set_default_timeout(10000)
  p.goto(os.environ['GOZI_DEMO_URL'])
  p.wait_for_function('window.goziShell && !!currentChartData')
  if width==390:
   for label,route in [('Market','market/overview'),('News','news'),('Discover','screener'),('Chart','chart')]:
    p.locator('#mobile-bottom-nav').get_by_text(label,exact=True).click()
    p.wait_for_function('goziShell.route==="'+route+'"')
   continue
  p.click('#workspace-rail [data-action=screener]')
  scan=p.locator('.compact-scan')
  builder=scan.get_by_role('button',name='Filter Builder',exact=True)
  builder.click()
  for symbol in ['TEST','DEMO','TEST']:
   scan.locator('.scan-grid tbody').get_by_text(symbol,exact=True).click()
   p.wait_for_function("currentTicker==='"+symbol+"'")
   assert builder.get_attribute('aria-pressed')=='true'
   assert scan.get_by_role('button',name='Summary',exact=True).get_attribute('aria-pressed')=='false'
 print('Sequential ticker and mobile dock passed')
