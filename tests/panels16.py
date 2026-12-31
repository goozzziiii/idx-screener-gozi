"""Check the personal loopback workspace in a fresh browser without capturing prices."""
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium')
 p=b.new_page(viewport=dict(width=1440,height=900))
 p.set_default_timeout(9000)
 errors=[]
 p.on("pageerror",lambda e: errors.append(str(e)))
 p.goto("http://127.0.0.1:8787/")
 p.wait_for_function("window.goziShell && !!currentChartData")
 p.click('#workspace-rail [data-action=screener]')
 p.wait_for_selector('.scan-grid tbody tr')
 for w in [300,350,400,500]:
    grip=p.locator('#screener-drawer-resizer').bounding_box()
    x,y=grip['x']+1,grip['y']+30
    p.mouse.move(x,y)
    p.mouse.down()
    p.mouse.move(x+p.locator('#screener-drawer').bounding_box()['width']-w,y)
    p.mouse.up()
    p.wait_for_timeout(300)
    sizes=p.evaluate("""()=>['#screener-drawer','.compact-scan','.scan-grid','.scan-tools','#build-id'].map(s=>{const n=document.querySelector(s);return [n.offsetWidth,n.scrollWidth-n.clientWidth]})""")
    assert sizes[0][0]==w and all(width and overflow<=1 for width,overflow in sizes),sizes
 p.select_option('[aria-label=Preset]','Momentum')
 p.click('#maximize-scan')
 p.wait_for_selector('#shell-page .criteria button')
 p.click('#dock-scan')
 p.wait_for_selector('.compact-scan .criteria button')
 for expanded in (True,False):
    if not expanded:p.click('#global-toggle')
    for key in ['watch','all','screener']:
        p.click('#workspace-rail [data-action='+key+']')
        expected=500 if key=='screener' else (1440*.29 if expanded else 470)
        assert abs(p.locator('#screener-drawer').bounding_box()['width']-expected)<.02
 p.reload()
 p.wait_for_selector('.compact-scan .criteria button')
 assert p.locator('#screener-drawer').bounding_box()['width']==500
 for alias,panel in [('symbols','all'),('watchlist','watch')]:
    p.evaluate('key=>goziShell.navigate(key)',alias)
    p.wait_for_selector(f'#screener-drawer[data-panel="{panel}"]:visible')
 if not p.is_visible('#global-nav'):p.click('#global-toggle')
 for path in ['screener','settings','chart']:
    p.click(f'#global-nav a[href="#/{path}"]')
    p.wait_for_selector(f'body[data-route="{path}"]')
    if path=='settings':
        assert 'Personal' in p.inner_text('#shell-page')
 assert not errors,errors
 b.close()
